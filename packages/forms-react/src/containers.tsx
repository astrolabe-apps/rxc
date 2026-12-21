import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import type { Control, ReadContext } from "@rx-controls/core";
import { useControl, useReactive, type Rendered } from "@rx-controls/react";
import { getProp, type FormProp } from "./props.js";
import type { LookName, PortableStyle, LookRef } from "./looks.js";
import { useRenderers, type RegistrySlot } from "./registry.js";
import {
  FormScopeProvider,
  narrowScope,
  useBoundScope,
  type Presence,
  type ScopeState,
} from "./scope.js";
import {
  useChildValidationScope,
  useChildValidationScopes,
  useValidationScope,
  ValidationScopeProvider,
  type ValidationScopeImpl,
} from "./validationScope.js";
import type { CheckOptions } from "./validation.js";
import { boundaryName, resolveImpl } from "./boundaryParts.js";
import { afterMount, useCommitEffect } from "./commitEffect.js";
import { GroupHeadingContext } from "./groupHeading.js";

/**
 * Give each scope the `reveal` a refused check uses before it focuses a field
 * inside: `shown(key)` — its content is in sight already, or can't be brought
 * into it; `show(key)` — bring it into sight, which moves `committed`. The
 * focus is handed on a commit after that move's, so it lands on content that
 * is on screen even where the library shows it from a commit-phase update of
 * its own — Ant's tab panes, through rc-motion, are still `display: none`
 * when the switch itself commits. Both commits are before paint.
 */
function useReveals(
  scopes: Map<string, ValidationScopeImpl>,
  shown: (key: string) => boolean,
  show: (key: string) => void,
  committed: unknown,
) {
  const pending = useRef<(() => void) | undefined>(undefined);
  const latest = useRef({ shown, show });
  latest.current = { shown, show };
  useEffect(() => {
    for (const [k, s] of scopes)
      s.reveal = (then) => {
        if (latest.current.shown(k)) return false;
        pending.current = then;
        latest.current.show(k);
        return true;
      };
    return () => {
      for (const s of scopes.values()) s.reveal = undefined;
    };
  }, [scopes]);
  const [settled, settle] = useState(0);
  useCommitEffect(() => {
    if (pending.current) settle((n) => n + 1);
  }, [committed]);
  useCommitEffect(() => {
    const then = pending.current;
    if (!then) return;
    pending.current = undefined;
    afterMount(then);
  }, [settled]);
}

/**
 * One panel's content: its scope — `rendered` when shown, `silent` when not,
 * `hidden` when its item is — and its validation scope, around the author's
 * children. Memoised on what it depends on, so a strip re-rendering does not
 * hand every panel a new scope object.
 */
function usePanels(
  scope: ScopeState,
  keys: string[],
  shown: (key: string) => boolean,
  hidden: (FormProp<boolean | undefined> | undefined)[],
  scopes: Map<string, ValidationScopeImpl>,
): Map<string, ScopeState> {
  const signature = JSON.stringify(keys.map((k) => [k, shown(k)]));
  const hiddenProps = useStableList(hidden);
  return useMemo(() => {
    const m = new Map<string, ScopeState>();
    (JSON.parse(signature) as [string, boolean][]).forEach(([k, on], i) => {
      const h = hiddenProps[i];
      // `undefined` — an expression still pending — shows, as a group's does.
      const presence = (rc: ReadContext): Presence =>
        getProp(rc, h) === true ? "hidden" : on ? "rendered" : "silent";
      m.set(k, narrowScope(scope, { presence }));
    });
    return m;
    // `scopes` is keyed the same way; its identity follows `keys`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, signature, hiddenProps, scopes]);
}

/**
 * The same array as last render when every element is the same — so a list
 * of props rebuilt each render keys a memo only when one of them moved.
 */
function useStableList<T>(list: T[]): T[] {
  const last = useRef(list);
  const prev = last.current;
  if (prev.length !== list.length || list.some((x, i) => x !== prev[i]))
    last.current = list;
  return last.current;
}

/** An item's `hidden`, resolved: only `true` hides — pending shows. */
function itemHidden(
  rc: ReadContext,
  item: { hidden?: FormProp<boolean | undefined> },
): boolean {
  return getProp(rc, item.hidden) === true;
}

/**
 * Leaving a panel touches it, the way leaving a field touches that: when
 * `current` moves on from a value, `leave` runs with the one it left. From an
 * effect, so a page index moved by the data rather than a click counts too,
 * and the first render — nothing left yet — does nothing. Not while `locked`:
 * a read-only or disabled region has nothing for the user to fix, and design
 * mode shows everything at once.
 */
function useTouchOnLeave<K>(
  current: K,
  leave: (left: K) => void,
  locked: boolean,
) {
  const last = useRef(current);
  useEffect(() => {
    const left = last.current;
    last.current = current;
    if (left !== current && !locked) leave(left);
  }, [current, leave, locked]);
}

/** Locked for {@link useTouchOnLeave}: read-only, disabled or design mode. */
function lockedHere(scope: ScopeState, rc: ReadContext): boolean {
  return scope.designMode || scope.disabled(rc) || scope.readOnly(rc);
}

function panel(
  scope: ScopeState,
  vscope: ValidationScopeImpl,
  children: ReactNode,
): ReactNode {
  return (
    <FormScopeProvider scope={scope}>
      <ValidationScopeProvider value={vscope}>{children}</ValidationScopeProvider>
    </FormScopeProvider>
  );
}

/**
 * One tab.
 *
 * @group Authoring
 */
export interface TabItem {
  /** Stable identity. */
  key: string;
  /** The tab's label. */
  title: ReactNode;
  /**
   * Hide the tab: off the strip, and its panel `hidden` — mounted, but its
   * fields stop validating and `clearHidden` applies, as under a hidden
   * group. `undefined` from a resolved prop is pending, and shows. A hidden
   * active tab hands over to the first shown one.
   */
  hidden?: FormProp<boolean | undefined>;
  /** The panel. */
  children: ReactNode;
}

/**
 * What an author writes on a tab strip. Structured rather than `children`,
 * because a container that needs per-child metadata cannot read it from an
 * opaque node.
 *
 * Inactive panels are `silent`: mounted, off screen, and still validating, so
 * an inactive tab can show that something in it is invalid.
 *
 * @group Authoring
 */
export interface TabsProps {
  /** The tabs, in order. */
  items: TabItem[];
  /** Hide the tab strip and every panel. */
  hidden?: FormProp<boolean | undefined>;
  /** Lock every panel. */
  disabled?: FormProp<boolean>;
  /** Make every panel read-only. */
  readOnly?: FormProp<boolean>;
  /**
   * A named look the implementation's theme resolves for this container: its
   * `control` part is the container's own element. A name the theme does
   * not know draws the base look, with a warning in development.
   */
  look?: FormProp<LookName | readonly LookName[] | undefined>;
  /** CSS for the container, for the rare case a look does not cover; applied after the look. */
  style?: FormProp<PortableStyle | undefined>;
  /**
   * CSS for every tab button, applied after the look's `entry` /
   * `selected` / `notSelected` parts. It cannot tell the active tab from the
   * others: a look's `selected` part does that. Its text properties go to the
   * tab's words.
   */
  tabStyle?: FormProp<PortableStyle | undefined>;
  /**
   * CSS for every content panel, applied after the look's `panel` part. It
   * never shows an inactive panel. On React Native its text properties reach
   * no further than the panel's own view: text does not inherit there, so a
   * field's words keep their own look.
   */
  panelStyle?: FormProp<PortableStyle | undefined>;
  /**
   * The key of the tab open at first. Read once, at mount; a value already in
   * {@link TabsProps.tab} wins over it. Absent, unknown or hidden, the first
   * shown tab opens.
   */
  defaultTab?: string;
  /**
   * Where the active tab's key lives: read it for the current tab, write it
   * to switch — a switch made this way touches the tab left, as a click does.
   * Left `undefined`, the boundary fills it in after mount with the tab it
   * opened ({@link TabsProps.defaultTab}, else the first shown), and set back
   * to `undefined` later it opens that default again. An unknown or hidden
   * key is replaced by the first shown tab's. Absent, the active tab is
   * component state.
   */
  tab?: Control<string | undefined>;
  /**
   * The tab strip's name in the validation tree. Its tabs are its children,
   * keyed by item key.
   */
  validationKey?: string;
}

/**
 * One tab, as the implementation sees it.
 *
 * @group Implementations
 */
export interface TabsRenderItem {
  /** Stable identity. */
  key: string;
  /** The tab's label. */
  title: ReactNode;
  /** The panel, already wrapped in its own scope. Render it always. */
  content: ReactNode;
  /** The active panel — or every shown panel, in design mode. */
  active: boolean;
  /**
   * The tab is hidden: draw no tab for it, and keep its panel mounted and
   * off screen, like any inactive one. Never `active`.
   */
  hidden: boolean;
  /**
   * A touched field in this panel is showing an error — see
   * {@link ValidationScope.showingErrors}. Leaving a tab touches it, so a tab
   * left unfinished is marked while its errors are off screen.
   */
  invalid: boolean;
}

/**
 * What a tab-strip implementation receives.
 *
 * **Every panel must be mounted, always** — a hidden item's too — and an
 * inactive one hidden with a style or the `hidden` attribute, in a parent
 * that does not change when its item hides. A panel that never mounted registers
 * nothing and validates nothing, so a library's lazy mounting has to be
 * turned off — and never through React's `<Activity>`, which keeps the markup
 * but tears down the effects validation lives in.
 *
 * @group Implementations
 */
export interface TabsRenderProps {
  /** The tabs, in order. */
  items: TabsRenderItem[];
  /** The active tab's key. */
  activeKey: string;
  /** Switch tabs. */
  setActive(key: string): void;
  /** Design mode: show every panel at once. */
  stacked: boolean;
  /** Hide the whole strip, without unmounting it. */
  hidden: boolean;
  /** The look the form named, for the theme to resolve; the base look when it names none. */
  look?: LookRef;
  /** CSS for the container, applied after the look. */
  style?: PortableStyle;
  /**
   * CSS for every tab button, applied after the look's `entry` and
   * `selected` / `notSelected` parts. Its text properties belong on the tab's
   * words. It must not hide the marking of an invalid tab.
   */
  tabStyle?: PortableStyle;
  /**
   * CSS for every panel, applied after the look's `panel` part. An inactive
   * panel stays hidden whatever this says: apply its hiding last.
   */
  panelStyle?: PortableStyle;
}

/**
 * What a tabs boundary draws with.
 *
 * @group Extensions
 */
export type TabsImplSource = ComponentType<TabsRenderProps> | RegistrySlot;

/**
 * Build a tab-strip component: the active tab, a scope and a validation scope
 * per panel, and `silent` for the inactive ones.
 *
 * @group Extensions
 */
export function tabsRenderer(source: TabsImplSource): ComponentType<TabsProps> {
  function TabsBoundary(props: TabsProps): Rendered {
    const { rc, rendered, update } = useReactive();
    const renderers = useRenderers();
    const scope = useBoundScope(props);
    const { items } = props;
    const keys = items.map((i) => i.key);

    const hiddenAt = items.map((i) => itemHidden(rc, i));
    const shownItems = items.filter((_, i) => !hiddenAt[i]);
    const internal = useControl<string | undefined>(undefined);
    const active = props.tab ?? internal;
    // Read once: a later change to the prop moves nothing.
    const [defaultTab] = useState(props.defaultTab);
    const stored = rc.getValue(active);
    const wanted = stored ?? defaultTab;
    // A hidden or unknown tab is never the active one: the first shown tab
    // stands in, in this very render, and the effect below makes it stick.
    // So does the default, for a control left `undefined`.
    const resolved = shownItems.some((i) => i.key === wanted)
      ? wanted
      : (shownItems[0]?.key ?? wanted);
    const activeKey = resolved ?? "";
    const stacked = scope.designMode;
    // The strip's own scope, then one per tab under it, kept across renders
    // so what fields inside registered survives a tab switch.
    const stripScope = useChildValidationScope(
      useValidationScope(),
      "tabs",
      props.validationKey,
    );
    const scopes = useChildValidationScopes(stripScope, "tab", keys);
    const panels = usePanels(
      scope,
      keys,
      (k) => stacked || k === activeKey,
      items.map((i) => i.hidden),
      scopes,
    );

    useTouchOnLeave(
      activeKey,
      (left) => scopes.get(left)?.touchAll(),
      lockedHere(scope, rc),
    );

    useEffect(() => {
      if (resolved !== undefined && resolved !== stored)
        update((wc) => wc.setValue(active, resolved));
    }, [resolved, stored, active, update]);
    // A refused check focusing a field on another tab switches to it first.
    // A hidden tab cannot be shown, and in design mode every panel is.
    useReveals(
      scopes,
      (k) => stacked || k === activeKey || hiddenAt[keys.indexOf(k)] === true,
      (k) => update((wc) => wc.setValue(active, k)),
      activeKey,
    );

    const Impl = resolveImpl(source as ComponentType<never>, renderers);
    const renderProps: TabsRenderProps = {
      items: items.map((item, i) => ({
        key: item.key,
        title: item.title,
        active: !hiddenAt[i] && (stacked || item.key === activeKey),
        hidden: hiddenAt[i],
        invalid: scopes.get(item.key)!.showingErrors(rc),
        content: panel(panels.get(item.key)!, scopes.get(item.key)!, item.children),
      })),
      activeKey,
      setActive: (k) => update((wc) => wc.setValue(active, k)),
      stacked,
      hidden: scope.presence(rc) !== "rendered",
      look: getProp(rc, props.look),
      style: getProp(rc, props.style),
      tabStyle: getProp(rc, props.tabStyle),
      panelStyle: getProp(rc, props.panelStyle),
    };
    return rendered(<Impl {...renderProps} />);
  }
  TabsBoundary.displayName = boundaryName(
    "TabsBoundary",
    source as ComponentType<never>,
  );
  return TabsBoundary;
}

/**
 * One wizard page.
 *
 * @group Authoring
 */
export interface WizardPage {
  /** Stable identity. */
  key: string;
  /**
   * The step's label, in the step strip. Optional under
   * {@link WizardProps.navigation} `none`, where nothing draws it; without
   * one, a built-in strip numbers the step.
   */
  title?: ReactNode;
  /**
   * Hide the page: out of the step sequence — Next and Back skip it — and
   * `hidden` like a hidden group's content, mounted but not validating, with
   * `clearHidden` applying. `undefined` is pending, and shows. If the current
   * page hides, the wizard moves to the next shown page, or else the
   * previous one.
   */
  hidden?: FormProp<boolean | undefined>;
  /** The page. */
  children: ReactNode;
}

/**
 * What an author writes on a wizard. Pages not yet reached are `silent`.
 *
 * @group Authoring
 */
export interface WizardProps {
  /** The pages, in order. */
  items: WizardPage[];
  /**
   * Where the page index lives. Bound, it survives a remount and can be saved
   * or deep-linked; absent, it is component state.
   */
  page?: Control<number | undefined>;
  /**
   * Who moves between pages. `builtin` (the default): the implementation
   * draws the step strip and Back / Next. `none`: it draws neither, and the
   * pages' own actions move it — through {@link useWizard}, or by writing a
   * bound `page`. Everything else is the wizard's either way: one page at a
   * time, every page mounted and validating, hidden pages skipped, a page
   * left touched.
   */
  navigation?: "builtin" | "none";
  /** Hide the wizard. */
  hidden?: FormProp<boolean | undefined>;
  /** Lock every page. */
  disabled?: FormProp<boolean>;
  /** Make every page read-only. */
  readOnly?: FormProp<boolean>;
  /**
   * A named look the implementation's theme resolves for this container: its
   * `control` part is the container's own element. A name the theme does
   * not know draws the base look, with a warning in development.
   */
  look?: FormProp<LookName | readonly LookName[] | undefined>;
  /** CSS for the container, for the rare case a look does not cover; applied after the look. */
  style?: FormProp<PortableStyle | undefined>;
  /**
   * The wizard's name in the validation tree. Its pages are its children,
   * keyed by item key — so "is the Who page still checking?" is
   * `useValidation().root.find(rc, "signup")?.child(rc, "who")?.pending(rc)`.
   */
  validationKey?: string;
}

/**
 * One page, as the implementation sees it.
 *
 * @group Implementations
 */
export interface WizardRenderItem {
  /** Stable identity. */
  key: string;
  /** The step's label. Absent, number the step. */
  title?: ReactNode;
  /** The page, already scoped. Render it always, hidden when not active. */
  content: ReactNode;
  /** The current page — or every shown page, in design mode. */
  active: boolean;
  /**
   * The page is hidden: no step for it, its page mounted and off screen.
   * Never `active`. Number the steps over the shown pages.
   */
  hidden: boolean;
  /**
   * A touched field on this page is showing an error — see
   * {@link ValidationScope.showingErrors}. Leaving a page touches it, and so
   * does a refused Next.
   */
  invalid: boolean;
  /** The user has been to this page. */
  visited: boolean;
}

/**
 * What a wizard implementation receives. The same mounting rule as
 * {@link TabsRenderProps}: every page, always.
 *
 * @group Implementations
 */
export interface WizardRenderProps {
  /** The pages, in order. */
  items: WizardRenderItem[];
  /** The current page, as an index into `items` — never a hidden one. */
  index: number;
  /** There is a shown page before this one. */
  canBack: boolean;
  /** There is a shown page after this one. */
  canNext: boolean;
  /**
   * The page's {@link ValidationScope.check}, then advance if it passed: wait
   * for the page's asynchronous validators, and if a rule on the page fails,
   * touch the page so its errors show and stay. Returns the promise, so a
   * button drawing it shows busy.
   */
  next(): Promise<void>;
  /** Go back to the previous shown page. */
  back(): void;
  /** Go to a page, by index into `items`. Does nothing for a hidden one. */
  goTo(index: number): void;
  /** Design mode: show every page at once. */
  stacked: boolean;
  /**
   * `builtin`: draw the step strip and Back / Next. `none`: draw only the
   * pages — the host's own actions move the wizard.
   */
  navigation: "builtin" | "none";
  /** Hide the whole wizard, without unmounting it. */
  hidden: boolean;
  /** The look the form named, for the theme to resolve; the base look when it names none. */
  look?: LookRef;
  /** CSS for the container, applied after the look. */
  style?: PortableStyle;
}

/**
 * The nearest wizard, for code inside its pages — a host-driven wizard's
 * own actions ({@link WizardProps.navigation} `none`), or any page that
 * wants to move it. The methods always act on the wizard as it is now, so a
 * handler holding them across an `await` moves from the current page, not
 * the one it started on.
 *
 * @group Authoring
 */
export interface WizardController {
  /** The current page's key. */
  page: string | undefined;
  /** There is a shown page before this one. */
  canBack: boolean;
  /** There is a shown page after this one. */
  canNext: boolean;
  /**
   * The current page's {@link ValidationScope.check}, without moving: its
   * asynchronous validators awaited, and on a refusal its fields touched and
   * the first in error focused. For a page whose next page a server call
   * decides — check, call, then {@link WizardController.goTo} where the
   * answer says.
   */
  check(options?: CheckOptions): Promise<boolean>;
  /**
   * What the built-in Next does: the page's {@link WizardController.check} —
   * its asynchronous validators awaited, and if a rule fails its fields
   * touched and the first in error focused — then the next shown page if it
   * passed. Resolves to whether it passed,
   * so an action can go on to its server call only then.
   */
  next(): Promise<boolean>;
  /** Go back to the previous shown page. */
  back(): void;
  /**
   * Go to a page by key, unchecked — for an outcome the host decided, such
   * as a server call's. The page left is touched, as on any move. Does
   * nothing for a hidden page or an unknown key.
   */
  goTo(key: string): void;
}

const WizardContext = createContext<WizardController | undefined>(undefined);

/**
 * The nearest {@link WizardController}. Throws outside a wizard.
 *
 * @group Authoring
 */
export function useWizard(): WizardController {
  const w = useContext(WizardContext);
  if (!w) throw new Error("useWizard() must be called inside a <Wizard>'s page");
  return w;
}

/**
 * What a wizard boundary draws with.
 *
 * @group Extensions
 */
export type WizardImplSource = ComponentType<WizardRenderProps> | RegistrySlot;

/**
 * Build a wizard component.
 *
 * @group Extensions
 */
export function wizardRenderer(
  source: WizardImplSource,
): ComponentType<WizardProps> {
  function WizardBoundary(props: WizardProps): Rendered {
    const { rc, rendered, update } = useReactive();
    const renderers = useRenderers();
    const scope = useBoundScope(props);
    const { items, page } = props;
    const keys = items.map((i) => i.key);

    const internal = useControl(0);
    const indexControl = page ?? internal;
    const hiddenAt = items.map((i) => itemHidden(rc, i));
    const after = (from: number) => {
      for (let j = from + 1; j < items.length; j++) if (!hiddenAt[j]) return j;
    };
    const before = (from: number) => {
      for (let j = from - 1; j >= 0; j--) if (!hiddenAt[j]) return j;
    };
    const raw = Math.min(
      Math.max(rc.getValue(indexControl) ?? 0, 0),
      Math.max(items.length - 1, 0),
    );
    // Never a hidden page: the next shown one stands in, else the previous —
    // in this render, and the effect below makes it stick.
    const index = hiddenAt[raw] ? (after(raw) ?? before(raw) ?? raw) : raw;
    const stacked = scope.designMode;
    const wizardScope = useChildValidationScope(
      useValidationScope(),
      "wizard",
      props.validationKey,
    );
    const scopes = useChildValidationScopes(wizardScope, "page", keys);
    // A page not reached yet is `silent`: it validates, which is what the
    // step marker reports and what refuses a premature Next.
    const panels = usePanels(
      scope,
      keys,
      (k) => stacked || keys.indexOf(k) === index,
      items.map((i) => i.hidden),
      scopes,
    );
    const goTo = (i: number | undefined) => {
      if (i === undefined || i < 0 || i >= items.length || hiddenAt[i]) return;
      update((wc) => wc.setValue(indexControl, i));
    };
    useEffect(() => {
      if (index !== raw) update((wc) => wc.setValue(indexControl, index));
    }, [index, raw, indexControl, update]);

    useTouchOnLeave(
      index,
      (left) => {
        const k = keys[left];
        if (k !== undefined) scopes.get(k)?.touchAll();
      },
      lockedHere(scope, rc),
    );

    // The page's gate — the same `check()` a form's submit is.
    const checkPage = async (options?: CheckOptions) => {
      const current = items[index];
      return current ? scopes.get(current.key)!.check(options) : false;
    };
    const checkedNext = async () => {
      const checked = index;
      const passed = await checkPage();
      // Only from the page that was checked: one moved away from while its
      // validators settled stays where the user took it.
      if (passed && latest.current.index === checked)
        latest.current.goTo(latest.current.after());
      return passed;
    };
    // The controller's methods read the latest render's, so one captured
    // before an await still moves from where the wizard is now.
    const current = {
      index,
      checkPage,
      checkedNext,
      goTo,
      after: () => after(index),
      back: () => goTo(before(index)),
      keys,
    };
    const latest = useRef(current);
    latest.current = current;
    const pageKey = keys[index];
    const canBack = before(index) !== undefined;
    const canNext = after(index) !== undefined;
    const controller = useMemo<WizardController>(
      () => ({
        page: pageKey,
        canBack,
        canNext,
        check: (options) => latest.current.checkPage(options),
        next: () => latest.current.checkedNext(),
        back: () => latest.current.back(),
        goTo: (key) => {
          const i = latest.current.keys.indexOf(key);
          if (i >= 0) latest.current.goTo(i);
        },
      }),
      [pageKey, canBack, canNext],
    );

    const Impl = resolveImpl(source as ComponentType<never>, renderers);
    const renderProps: WizardRenderProps = {
      items: items.map((item, i) => ({
        key: item.key,
        title: item.title,
        active: !hiddenAt[i] && (stacked || i === index),
        hidden: hiddenAt[i],
        visited: i <= index,
        invalid: scopes.get(item.key)!.showingErrors(rc),
        content: panel(panels.get(item.key)!, scopes.get(item.key)!, item.children),
      })),
      index,
      canBack,
      canNext,
      next: async () => void (await checkedNext()),
      back: () => goTo(before(index)),
      goTo,
      stacked,
      navigation: props.navigation ?? "builtin",
      hidden: scope.presence(rc) !== "rendered",
      look: getProp(rc, props.look),
      style: getProp(rc, props.style),
    };
    return rendered(
      <WizardContext.Provider value={controller}>
        <Impl {...renderProps} />
      </WizardContext.Provider>,
    );
  }
  WizardBoundary.displayName = boundaryName(
    "WizardBoundary",
    source as ComponentType<never>,
  );
  return WizardBoundary;
}

/**
 * What an author writes on a dialog. Its content is `silent` while closed, so a
 * required field inside a dialog that was never opened still reports, and
 * `clearHidden` never wipes it.
 *
 * @group Authoring
 */
export interface DialogProps {
  /** Open or closed — a value, a derivation, or a control to bind to. */
  open: FormProp<boolean>;
  /** The user dismissed the dialog. */
  onClose?: () => void;
  /** The heading, drawn as a heading that names the dialog. */
  title?: FormProp<ReactNode>;
  /**
   * Draw the implementation's own Close action (its button, or a close icon).
   * `false` for a dialog whose content brings its own way out — "Yes, go
   * ahead" / "No, stay" — so it does not offer a third. Escape, a back button
   * and the backdrop still dismiss it through `onClose`. Defaults to `true`.
   */
  closeAction?: FormProp<boolean | undefined>;
  /** Hide the dialog and its content. */
  hidden?: FormProp<boolean | undefined>;
  /** Lock the content. */
  disabled?: FormProp<boolean>;
  /** Make the content read-only. */
  readOnly?: FormProp<boolean>;
  /**
   * A named look the implementation's theme resolves for this container: its
   * `control` part is the container's own element. A name the theme does
   * not know draws the base look, with a warning in development.
   */
  look?: FormProp<LookName | readonly LookName[] | undefined>;
  /** CSS for the container, for the rare case a look does not cover; applied after the look. */
  style?: FormProp<PortableStyle | undefined>;
  /** The dialog's name in the validation tree. */
  validationKey?: string;
  /** The content. */
  children: ReactNode;
}

/**
 * What a dialog implementation receives.
 *
 * The content must stay **mounted while closed**, in one parent that never
 * changes: an unmounted dialog validates nothing, and moving the content
 * between an inline parent and a portal remounts it.
 *
 * @group Implementations
 */
export interface DialogRenderProps {
  /** Show it. */
  open: boolean;
  /**
   * Design mode: draw the content in place, with no portal and no chrome.
   * Decided by the boundary, so no implementation has to know design mode.
   */
  inline: boolean;
  /**
   * The heading. Drawn as a heading (level 2: a modal starts its own outline)
   * that names the dialog.
   */
  title?: ReactNode;
  /**
   * Draw the implementation's own Close action. `false`: the content brings
   * its own, so draw none — `onClose` still answers Escape and the backdrop.
   */
  closeAction: boolean;
  /** The content, already scoped. Always rendered. */
  content: ReactNode;
  /**
   * A touched field inside is showing an error — see
   * {@link ValidationScope.showingErrors}. Closing the dialog touches its
   * content, so a trigger drawn beside it can show what was left unfinished.
   */
  invalid: boolean;
  /** Call when the user dismisses it. */
  onClose(): void;
  /** Hide it entirely, without unmounting. */
  hidden: boolean;
  /** The look the form named, for the theme to resolve; the base look when it names none. */
  look?: LookRef;
  /** CSS for the container, applied after the look. */
  style?: PortableStyle;
}

/**
 * What a dialog boundary draws with.
 *
 * @group Extensions
 */
export type DialogImplSource = ComponentType<DialogRenderProps> | RegistrySlot;

/**
 * Build a dialog component.
 *
 * @group Extensions
 */
export function dialogRenderer(
  source: DialogImplSource,
): ComponentType<DialogProps> {
  function DialogBoundary(props: DialogProps): Rendered {
    const { rc, rendered } = useReactive();
    const renderers = useRenderers();
    const scope = useBoundScope(props);
    const open = getProp(rc, props.open) ?? false;
    const inline = scope.designMode;
    // Closed is `silent`: the content validates, and clearHidden leaves it.
    const presence: Presence = open || inline ? "rendered" : "silent";
    const validation = useChildValidationScope(
      useValidationScope(),
      "dialog",
      props.validationKey,
    );
    const contentScope = useMemo(
      () => narrowScope(scope, { presence: () => presence }),
      [scope, presence],
    );
    // However it closes — dismissed, or the author's own control — closing
    // is leaving it.
    useTouchOnLeave(
      open,
      (wasOpen) => {
        if (wasOpen) validation.touchAll();
      },
      lockedHere(scope, rc),
    );
    const Impl = resolveImpl(source as ComponentType<never>, renderers);
    const renderProps: DialogRenderProps = {
      open,
      inline,
      title: getProp(rc, props.title),
      closeAction: getProp(rc, props.closeAction) ?? true,
      invalid: validation.showingErrors(rc),
      onClose: () => props.onClose?.(),
      hidden: scope.presence(rc) !== "rendered",
      look: getProp(rc, props.look),
      style: getProp(rc, props.style),
      content: panel(contentScope, validation, props.children),
    };
    return rendered(<Impl {...renderProps} />);
  }
  DialogBoundary.displayName = boundaryName(
    "DialogBoundary",
    source as ComponentType<never>,
  );
  return DialogBoundary;
}

/**
 * A title that shows or hides its content — a "how to find this", an
 * optional section. Closed, the content is `silent`, as a closed dialog's
 * is: mounted, still validating, never cleared, so a required field inside a
 * disclosure nobody opened still refuses the submit — and that submit opens
 * it to focus the field. Closing it touches the content, as leaving a tab
 * does. In design mode it shows its content. It is a level in the outline,
 * as a titled group is: a heading inside the content is one level below one
 * in the title.
 *
 * @group Authoring
 */
export interface DisclosureProps {
  /** What the toggle says. */
  title: FormProp<ReactNode>;
  /** Open at first. Default closed. Ignored when `open` is bound. */
  defaultOpen?: boolean;
  /** Where open lives, when the author or the data owns it. */
  open?: Control<boolean>;
  /** Hide it, toggle and content. */
  hidden?: FormProp<boolean | undefined>;
  /** Lock the content. The toggle still opens and closes. */
  disabled?: FormProp<boolean>;
  /** Make the content read-only. */
  readOnly?: FormProp<boolean>;
  /**
   * A named look the implementation's theme resolves for this container: its
   * `shell` part is the container, its `control` part the toggle row (what a
   * card around an accordion, and the row's layout, are). A name the theme does
   * not know draws the base look, with a warning in development.
   */
  look?: FormProp<LookName | readonly LookName[] | undefined>;
  /** CSS for the container, for the rare case a look does not cover; applied after the look. */
  style?: FormProp<PortableStyle | undefined>;
  /** Its name in the validation tree. */
  validationKey?: string;
  /** The content. */
  children: ReactNode;
}

/**
 * What a disclosure implementation receives: a toggle — a button with
 * `aria-expanded`, controlling the region under `id` — and the content,
 * always rendered, in one parent that never changes, off screen while
 * closed so a closed disclosure still validates.
 *
 * @group Implementations
 */
export interface DisclosureRenderProps {
  /** The region's id, for the toggle's `aria-controls`. */
  id: string;
  /** What the toggle says. */
  title?: ReactNode;
  /** Show the content. Always `true` in design mode. */
  open: boolean;
  /** Open or close it — the toggle's job. */
  setOpen(open: boolean): void;
  /** The content, already scoped. Always rendered. */
  content: ReactNode;
  /**
   * A touched field inside is showing an error — so the toggle can say so
   * while the content is closed. Closing touches the content.
   */
  invalid: boolean;
  /** Hide the whole disclosure, without unmounting it. */
  hidden: boolean;
  /** The look the form named, for the theme to resolve; the base look when it names none. */
  look?: LookRef;
  /** CSS for the container, applied after the look. */
  style?: PortableStyle;
}

/**
 * What a disclosure boundary draws with.
 *
 * @group Extensions
 */
export type DisclosureImplSource =
  | ComponentType<DisclosureRenderProps>
  | RegistrySlot;

/**
 * Build a disclosure component.
 *
 * @group Extensions
 */
export function disclosureRenderer(
  source: DisclosureImplSource,
): ComponentType<DisclosureProps> {
  function DisclosureBoundary(props: DisclosureProps): Rendered {
    const { rc, rendered, update } = useReactive();
    const renderers = useRenderers();
    const scope = useBoundScope(props);
    const id = useId();
    const internal = useControl(props.defaultOpen ?? false);
    const openControl = props.open ?? internal;
    const inline = scope.designMode;
    // A bound value not yet set reads closed.
    const open = inline || !!rc.getValue(openControl);
    // Closed is `silent`: the content validates, and clearHidden leaves it.
    const presence: Presence = open ? "rendered" : "silent";
    const validation = useChildValidationScope(
      useValidationScope(),
      "disclosure",
      props.validationKey,
    );
    // A level in the outline, as a titled group is: what is inside heads one
    // deeper than the toggle.
    const contentScope = useMemo(
      () =>
        narrowScope(scope, {
          presence: () => presence,
          headingLevel: scope.headingLevel + 1,
        }),
      [scope, presence],
    );
    useTouchOnLeave(
      open,
      (wasOpen) => {
        if (wasOpen) validation.touchAll();
      },
      lockedHere(scope, rc),
    );
    const setOpen = (v: boolean) => update((wc) => wc.setValue(openControl, v));
    // A refused check focusing a field inside opens it first.
    useReveals(
      useMemo(() => new Map([["", validation]]), [validation]),
      () => open,
      () => setOpen(true),
      open,
    );

    const Impl = resolveImpl(source as ComponentType<never>, renderers);
    const renderProps: DisclosureRenderProps = {
      id,
      title: getProp(rc, props.title),
      open,
      setOpen: (v) => {
        if (!inline) setOpen(v);
      },
      // A title inside is the content's own, never the enclosing group's.
      content: panel(
        contentScope,
        validation,
        <GroupHeadingContext.Provider value={undefined}>
          {props.children}
        </GroupHeadingContext.Provider>,
      ),
      invalid: validation.showingErrors(rc),
      hidden: scope.presence(rc) !== "rendered",
      look: getProp(rc, props.look),
      style: getProp(rc, props.style),
    };
    return rendered(<Impl {...renderProps} />);
  }
  DisclosureBoundary.displayName = boundaryName(
    "DisclosureBoundary",
    source as ComponentType<never>,
  );
  return DisclosureBoundary;
}
