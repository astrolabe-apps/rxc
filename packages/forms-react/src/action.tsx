import {
  createContext,
  useContext,
  useMemo,
  type ComponentType,
  type ReactNode,
} from "react";
import { useControl, useReactive, type Rendered } from "@rx-controls/react";
import { getProp, type FormProp } from "./props.js";
import type { LookName, PortableStyle, LookRef } from "./looks.js";
import type { IconSpec } from "./icons.js";
import { useRenderers, type RegistrySlot } from "./registry.js";
import { useBoundScope, useInternalScope } from "./scope.js";
import { bailout, boundaryName, resolveImpl } from "./boundaryParts.js";

/**
 * A button's look: one of the four emphases every implementation draws —
 * `primary`, `secondary`, `link`, and `group`, which draws no button at all:
 * the action is only a pressable wrapper around its children (legacy's
 * `actionStyle: "Group"`, a card that is a button) — or any {@link LookName} the implementation's
 * theme names ("quiet", "inlineLink"). A name the theme does not know draws as
 * `secondary`, with a warning in development. See {@link warnUnknownLook}.
 *
 * @group Authoring
 */
export type ActionLook = "primary" | "secondary" | "link" | "group" | LookName;

/**
 * Where a button's icon goes relative to its text; `replace` draws the icon
 * alone and uses the text as the accessible name (or `accessibleName`, where
 * given).
 *
 * @group Authoring
 */
export type IconPlacement = "before" | "after" | "replace";

/**
 * What a running asynchronous handler locks: nothing, this button, or the whole
 * form.
 *
 * @group Authoring
 */
export type DisableType = "none" | "self" | "global";

/**
 * What an author writes on a button.
 *
 * @group Authoring
 */
export interface ActionProps {
  /**
   * What the button does, in a camelCase word that names the deed — `apply`,
   * not `primaryButton`. The only handle a host has on a button it did not
   * write, and the key {@link ActionOverrideProvider} restyles by.
   */
  actionId: string;
  /** The label. */
  text?: FormProp<ReactNode>;
  /**
   * The button's name for assistive technology, where the visible text alone
   * is ambiguous — "Delete GML up to 26m" on one of many rows that each show
   * "Delete". Absent, the text is the name. With `iconPlacement: "replace"`
   * it is the name in place of the text.
   */
  accessibleName?: FormProp<string | undefined>;
  /**
   * Whether what this button shows or hides is showing, for a button that
   * toggles something it does not contain — "Show on map" / "Hide map".
   * Read out as expanded or collapsed. Absent, the button toggles nothing.
   */
  expanded?: FormProp<boolean | undefined>;
  /** An icon: a name the icon sets draw, or a node — see {@link IconSpec}. */
  icon?: FormProp<IconSpec>;
  /** Where the icon goes. Default `before`. */
  iconPlacement?: FormProp<IconPlacement>;
  /**
   * The handler. One that returns a promise shows the button busy until it
   * settles, and holds the lock `disableType` names.
   */
  onClick?: () => unknown;
  /**
   * Submit the enclosing form instead: its `check()`, then its `onSubmit`
   * (see {@link FormProps.onSubmit}), busy until that settles. It is also the
   * form's default button — what Enter in a field presses, where the
   * implementation draws a form element. `onClick` is not called. Outside any
   * form with an `onSubmit`, the button falls back to `onClick`.
   */
  submit?: boolean;
  /** Hide the button. */
  hidden?: FormProp<boolean | undefined>;
  /** Lock the button. */
  disabled?: FormProp<boolean>;
  /** What an asynchronous `onClick` locks while it runs. Default `self`. */
  disableType?: DisableType;
  /**
   * A named look the implementation's theme resolves for this boundary, every
   * part of it (button, text, wrapper). A name the theme does not know draws the base look,
   * with a warning in development. See `docs/FORMS-V2-LOOKS.md`.
   */
  look?: FormProp<ActionLook | readonly ActionLook[] | undefined>;
  /**
   * CSS for the button, for the rare case a look does not cover: a portable
   * subset, what means the same on the web and on React Native. Applied after
   * the look, so it wins.
   */
  style?: FormProp<PortableStyle | undefined>;
  /** CSS for the wrapper it sits in, as `style`. */
  shellStyle?: FormProp<PortableStyle | undefined>;
  /** Content drawn inside the button in place of icon and text, for any style. */
  children?: ReactNode;
}

/**
 * What a button implementation receives — the same shape whether the button
 * was written by an author or drawn by another renderer (a collection's Add, a
 * dialog's Apply). Busy state, the lock cascade and the design-mode stub are
 * already folded in.
 *
 * @group Implementations
 */
export interface ActionRenderProps {
  /** Which button this is. */
  actionId: string;
  /** The label. */
  text?: ReactNode;
  /**
   * The button's accessible name, when it differs from its text: the
   * platform's label on the pressable element (html `aria-label`, React
   * Native `accessibilityLabel`). Absent, the text names it.
   */
  accessibleName?: string;
  /**
   * Whether what the button toggles is showing: the platform's expanded state
   * on the pressable element (html `aria-expanded`, React Native
   * `accessibilityState.expanded`). Absent, the button toggles nothing.
   */
  expanded?: boolean;
  /** The icon: draw a name with {@link useDrawIcon}. */
  icon?: IconSpec;
  /** Where the icon goes. Absent means `before`. */
  iconPlacement?: IconPlacement;
  /** Call on click. */
  onClick: () => void;
  /**
   * The form's default button: draw it as the platform's submit control
   * (html `type="submit"`, so Enter in a field presses it), still calling
   * `onClick` and stopping the native submission.
   */
  submit: boolean;
  /** Draw disabled. */
  disabled: boolean;
  /** An asynchronous handler is running. */
  busy: boolean;
  /**
   * Its look: one of the three emphases, or a name for the theme to resolve —
   * drawn as `secondary` when the theme does not know it. Default `secondary`.
   */
  look: LookRef;
  /** CSS for the button, applied after the look. */
  style?: PortableStyle;
  /** CSS for the wrapper it sits in, applied after the look. */
  shellStyle?: PortableStyle;
  /** Content to draw inside the button in place of icon and text. */
  children?: ReactNode;
}

/**
 * Per-id appearance: a button implementation for each action id that should
 * look different from the implementation's own.
 *
 * @group Authoring
 */
export type ActionOverrides = Record<string, ComponentType<ActionRenderProps>>;

/**
 * The props of {@link ActionOverrideProvider}.
 *
 * @group Authoring
 */
export interface ActionOverrideProviderProps {
  /** Overrides for this region, merged over any enclosing ones. */
  value: ActionOverrides;
  /** The region they apply to. */
  children: ReactNode;
}

/**
 * Restyle buttons by id, for a region — including buttons the author never
 * wrote, such as a collection's Add. Provided by the app, not the
 * implementation: the registry says what a button looks like here, this says
 * what *this* button looks like. Nests, so a section can override again.
 *
 * @group Authoring
 */
export function ActionOverrideProvider({
  value,
  children,
}: ActionOverrideProviderProps): ReactNode {
  const parent = useActionOverrides();
  const merged = useMemo(() => ({ ...parent, ...value }), [parent, value]);
  return <OverridesContext.Provider value={merged}>{children}</OverridesContext.Provider>;
}

const OverridesContext = createContext<ActionOverrides>({});

/**
 * The overrides in effect at this position.
 *
 * @group Extensions
 */
export function useActionOverrides(): ActionOverrides {
  return useContext(OverridesContext);
}

/**
 * The action ids the framework's own buttons use. Every button the framework
 * draws itself has one of these, so every one can be overridden. A definition
 * may rename one for a particular control, so two lists on one page can be
 * styled apart.
 *
 * @group Authoring
 */
export const StandardActionIds = {
  /** Append an element to a collection. */
  add: "add",
  /** Remove one element from a collection. */
  remove: "remove",
  /** Open a staged edit of one element. */
  edit: "edit",
  /** Commit a staged edit. */
  apply: "apply",
  /** Discard a staged edit. */
  cancel: "cancel",
  /** Advance a wizard. */
  next: "next",
  /** Go back a wizard page. */
  back: "back",
  /** Dismiss a dialog. */
  close: "close",
} as const;

/**
 * One of {@link StandardActionIds}.
 *
 * @group Authoring
 */
export type StandardActionId =
  (typeof StandardActionIds)[keyof typeof StandardActionIds];

/**
 * What an action boundary draws with: a component of its own, or a registry
 * slot.
 *
 * @group Extensions
 */
export type ActionImplSource = ComponentType<ActionRenderProps> | RegistrySlot;

/**
 * Build a button component: resolves the props, folds the lock cascade, holds
 * busy state across an asynchronous handler, applies the override for its id,
 * and does nothing in design mode. Every button anyone draws is one of these.
 *
 * @group Extensions
 */
export function actionRenderer(
  source: ActionImplSource,
): ComponentType<ActionProps> {
  function ActionBoundary(props: ActionProps): Rendered {
    const { rc, rendered, update } = useReactive();
    const renderers = useRenderers();
    const overrides = useActionOverrides();
    const scope = useBoundScope(props);
    // The form's lock and submission live on the framework's own facets.
    const { globalLock: lock, submit: formSubmit } = useInternalScope();
    const submits = !!props.submit && formSubmit !== undefined;
    const busy = useControl(false);

    // `silent` keeps the button, like every boundary; its container hides it.
    const hidden = scope.presence(rc) === "hidden";
    const disabled = scope.disabled(rc) || rc.getValue(busy);
    const disableType = props.disableType ?? "self";
    const onClick = () => {
      if (scope.designMode || disabled) return;
      const result = submits ? formSubmit!() : props.onClick?.();
      if (!isThenable(result)) return;
      // `self` holds this button; `global` also holds the form's lock, which
      // the form reads as `disabled` for every boundary in it.
      const global = disableType === "global" ? lock : undefined;
      update((wc) => {
        if (disableType !== "none") wc.setValue(busy, true);
        if (global) wc.updateValue(global, (n) => n + 1);
      });
      // `finally`, so a rejection still surfaces as the handler's own.
      void Promise.resolve(result).finally(() =>
        update((wc) => {
          wc.setValue(busy, false);
          if (global) wc.updateValue(global, (n) => Math.max(0, n - 1));
        }),
      );
    };
    const Impl = (overrides[props.actionId] ??
      resolveImpl(
        source as ComponentType<never>,
        renderers,
      )) as ComponentType<ActionRenderProps>;
    return rendered(
      hidden ? null : (
        <Impl
          actionId={props.actionId}
          text={getProp(rc, props.text)}
          accessibleName={getProp(rc, props.accessibleName) || undefined}
          expanded={getProp(rc, props.expanded)}
          icon={getProp(rc, props.icon)}
          iconPlacement={getProp(rc, props.iconPlacement) ?? "before"}
          look={getProp(rc, props.look) ?? "secondary"}
          style={getProp(rc, props.style)}
          shellStyle={getProp(rc, props.shellStyle)}
          onClick={onClick}
          submit={submits}
          disabled={disabled}
          busy={rc.getValue(busy)}
        >
          {props.children}
        </Impl>
      ),
    );
  }
  ActionBoundary.displayName = boundaryName(
    "ActionBoundary",
    source as ComponentType<never>,
  );
  return bailout(ActionBoundary);
}

/** A promise, or anything shaped like one — what makes a click busy. */
function isThenable(v: unknown): v is PromiseLike<unknown> {
  return (
    v != null &&
    (typeof v === "object" || typeof v === "function") &&
    typeof (v as PromiseLike<unknown>).then === "function"
  );
}
