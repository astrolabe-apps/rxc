import {
  createContext,
  useContext,
  useMemo,
  type ComponentType,
  type ReactNode,
} from "react";
import type { Control, ReadContext } from "@rx-controls/core";
import type { FieldShellProps } from "./primitives.js";
import type { ErrorPlacement, ErrorTone } from "./field.js";

/**
 * A region's rule for how a field's shown error reads — see
 * {@link FieldDefaultsProps.errorTone}. Read through `rc`, so it re-runs as
 * the control's errors move. `undefined`: no opinion, the error reads as an
 * `error`.
 *
 * @group Authoring
 */
export type ErrorToneRule = (
  control: Control<unknown>,
  rc: ReadContext,
) => ErrorTone | undefined;

/**
 * Where a field's label sits: above its control (`vertical`) or beside it
 * (`horizontal`).
 *
 * @group Authoring
 */
export type FieldOrientation = "vertical" | "horizontal";

/**
 * What a {@link FieldDefaults} sets for the field shells under it.
 *
 * @group Authoring
 */
export interface FieldDefaultsProps {
  /**
   * The orientation of every field below whose widget can take a label
   * beside it — see {@link FieldShellProps.besideLabel}. A checkbox (its label
   * is its own, after it), a radio group, a check list and a collection (their
   * label names a column of options or rows) keep theirs above.
   * Unset: the enclosing provider's.
   */
  orientation?: FieldOrientation;
  /**
   * An orientation per widget (`FieldShellProps.widget`: `"textfield"`,
   * `"select"`, `"radio"`, …), over {@link orientation} — and applied whether
   * or not the widget would follow `orientation`, so it can put a radio
   * group's label beside its options. Merged over the enclosing provider's,
   * widget by widget.
   */
  widgets?: Readonly<Record<string, FieldOrientation | undefined>>;
  /**
   * Where the error of every field below is drawn: `below` the control, or
   * in a `tooltip` on it — a table of fields keeps one row height, opting in
   * once. A field's own `errorPlacement` wins. Unset: the enclosing
   * provider's, else `below`. See {@link FieldShellProps.errorPlacement}.
   */
  errorPlacement?: ErrorPlacement;
  /**
   * How the error of every field below reads while one shows: a rule given
   * the field's control, returning `error`, `warning` or nothing — one rule
   * for a whole form or table, e.g. "a warning when every error on the
   * control is under my warning key":
   *
   * ```tsx
   * <FieldDefaults errorTone={(c, rc) => {
   *   const keys = Object.keys(rc.getErrors(c));
   *   return keys.length && keys.every((k) => k === "warning") ? "warning" : undefined;
   * }}>
   * ```
   *
   * Define the rule once (module scope or `useCallback`): a new function
   * each render is a new default, and every field below re-renders.
   *
   * Asked only while the field shows an error. A field's own `errorTone`
   * wins; nothing from either, the error is an `error`. Unset: the
   * enclosing provider's rule. See {@link ErrorTone}.
   */
  errorTone?: ErrorToneRule;
  /** Everything below. */
  children: ReactNode;
}

interface FieldDefaultsValue {
  orientation?: FieldOrientation;
  errorPlacement?: ErrorPlacement;
  errorTone?: ErrorToneRule;
  widgets?: Readonly<Record<string, FieldOrientation | undefined>>;
  /** A field's own `orientation`, for its widget's shell alone. */
  field?: FieldOrientation;
}

const FieldDefaultsContext = createContext<FieldDefaultsValue | null>(null);

/**
 * Set the default orientation — label above or beside the control — and
 * where errors are drawn, for the field shells below, under every
 * implementation. Nests: a provider inside
 * another (a dialog, a section) overrides it for its own region.
 *
 * What a shell is drawn with, first that applies:
 * 1. an `orientation` the widget gives its shell itself (a checkbox with
 *    `labelPosition="before"`);
 * 2. the field's own `orientation`;
 * 3. the nearest provider's orientation for that widget (`widgets`);
 * 4. the nearest provider's `orientation`, if the widget can take a label
 *    beside it ({@link FieldShellProps.besideLabel});
 * 5. the implementation's default, `vertical`.
 *
 * Where its error is drawn: the field's own `errorPlacement`, else the
 * nearest provider's, else `below`. How it reads: the field's own
 * `errorTone`, else the nearest provider's rule, else `error`.
 *
 * ```tsx
 * <FieldDefaults orientation="horizontal">
 *   <TextField field={fields.name} label="Name" />    // beside
 *   <Checkbox field={fields.agree} label="I agree" /> // as before
 * </FieldDefaults>
 * ```
 *
 * @group Authoring
 */
export function FieldDefaults({
  orientation,
  widgets,
  errorPlacement,
  errorTone,
  children,
}: FieldDefaultsProps): ReactNode {
  const outer = useContext(FieldDefaultsContext);
  // Compared by content, so a `widgets` literal does not re-render every
  // shell below each time the provider's parent renders.
  const widgetsKey = widgets
    ? Object.keys(widgets)
        .sort()
        .map((k) => `${k}=${widgets[k] ?? ""}`)
        .join(",")
    : "";
  const value = useMemo<FieldDefaultsValue>(
    () => ({
      orientation: orientation ?? outer?.orientation,
      widgets: widgets ? { ...outer?.widgets, ...widgets } : outer?.widgets,
      errorPlacement: errorPlacement ?? outer?.errorPlacement,
      errorTone: errorTone ?? outer?.errorTone,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      outer?.orientation,
      outer?.widgets,
      outer?.errorPlacement,
      outer?.errorTone,
      orientation,
      widgetsKey,
      errorPlacement,
      errorTone,
    ],
  );
  return (
    <FieldDefaultsContext.Provider value={value}>
      {children}
    </FieldDefaultsContext.Provider>
  );
}

/**
 * A field's own `orientation`, for the shell its widget draws: over every
 * provider's. Rendered by the field boundary only when the field sets one.
 * @internal
 */
export function FieldOrientationScope({
  orientation,
  children,
}: {
  orientation: FieldOrientation | undefined;
  children: ReactNode;
}): ReactNode {
  const outer = useContext(FieldDefaultsContext);
  const value = useMemo<FieldDefaultsValue>(
    () => ({ ...outer, field: orientation }),
    [outer, orientation],
  );
  if (!orientation) return children;
  return (
    <FieldDefaultsContext.Provider value={value}>
      {children}
    </FieldDefaultsContext.Provider>
  );
}

/**
 * The nearest {@link FieldDefaults}, for the field boundary's own
 * resolution (the error tone needs the control and the boundary's `rc`).
 * @internal
 */
export function useFieldDefaults(): FieldDefaultsValue | null {
  return useContext(FieldDefaultsContext);
}

/**
 * Whether a shell's label can sit beside its control, by the widget's own
 * {@link FieldShellProps.besideLabel} or, unset, from its label: not a
 * `legend` over a group of choices, not a trailing label.
 *
 * @group Implementations
 */
export function canLabelBeside(p: FieldShellProps): boolean {
  return p.besideLabel ?? (p.labelAs !== "legend" && p.labelPosition !== "after");
}

/**
 * The orientation a shell is drawn with under the nearest {@link FieldDefaults}:
 * the precedence that component documents. `undefined` is the implementation's
 * default.
 *
 * @group Implementations
 */
export function resolveFieldOrientation(
  p: FieldShellProps,
  defaults: Omit<FieldDefaultsProps, "children"> & { field?: FieldOrientation } | null | undefined,
): FieldOrientation | undefined {
  if (p.orientation) return p.orientation;
  if (!defaults) return undefined;
  if (defaults.field) return defaults.field;
  const forWidget = p.widget !== undefined ? defaults.widgets?.[p.widget] : undefined;
  if (forWidget) return forWidget;
  return defaults.orientation && canLabelBeside(p) ? defaults.orientation : undefined;
}

const withDefaults = new WeakMap<
  ComponentType<FieldShellProps>,
  ComponentType<FieldShellProps>
>();

/**
 * The implementation's shell with the defaults applied: one stable component
 * per shell, which reads the defaults itself, so a provider changing its
 * values re-renders shells rather than remounting them.
 */
function shellWithDefaults(
  Shell: ComponentType<FieldShellProps>,
): ComponentType<FieldShellProps> {
  let wrapped = withDefaults.get(Shell);
  if (!wrapped) {
    const W = (p: FieldShellProps) => {
      const defaults = useContext(FieldDefaultsContext);
      const orientation = resolveFieldOrientation(p, defaults);
      const errorPlacement = p.errorPlacement ?? defaults?.errorPlacement;
      return <Shell {...p} orientation={orientation} errorPlacement={errorPlacement} />;
    };
    W.displayName = `FieldDefaults(${Shell.displayName ?? Shell.name ?? "fieldShell"})`;
    wrapped = W;
    withDefaults.set(Shell, wrapped);
  }
  return wrapped;
}

/**
 * The shell to draw: the implementation's own outside any
 * {@link FieldDefaults} (nothing changes for an app without one), else that
 * shell with the defaults applied.
 * @internal
 */
export function useShellWithDefaults(
  Shell: ComponentType<FieldShellProps>,
): ComponentType<FieldShellProps> {
  return useContext(FieldDefaultsContext) ? shellWithDefaults(Shell) : Shell;
}
