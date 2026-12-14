import {
  useEffect,
  useId,
  useRef,
  type ComponentType,
  type ReactNode,
} from "react";
import type { Control, ReadContext } from "@rx-controls/core";
import {
  useControl,
  useControlContext,
  useReactive,
  type Rendered,
} from "@rx-controls/react";
import { getProp, type FormProp } from "./props.js";
import type { LookName, PortableStyle, LookRef } from "./looks.js";
import type { IconSpec } from "./icons.js";
import { useRenderers, type RegistrySlot } from "./registry.js";
import { FormScopeProvider, useBoundScope } from "./scope.js";
import {
  FieldOrientationScope,
  useFieldDefaults,
  type FieldOrientation,
} from "./fieldDefaults.js";
import type { Tone } from "./display.js";
import {
  hiddenPending,
  useDefaultValue,
  useFieldValidation,
  useMirror,
  validatorEntries,
  useRestrictToAllowed,
  useClearHidden,
  type ClearedTo,
} from "./fieldValidation.js";
import { useValidationScope } from "./validationScope.js";
import {
  bailout,
  boundaryName,
  boundaryState,
  designChrome,
  extraProps,
  fieldContractKeys,
  republish,
  resolveImpl,
  visibilityFor,
} from "./boundaryParts.js";

/**
 * Where a field's help is drawn: under the control, or behind a button at the
 * label's end.
 *
 * @group Authoring
 */
export type HelpPlacement = "below" | "labelEnd";

/**
 * Where a field's error is drawn: under the control, or in a tooltip on the
 * control, shown while it is hovered or focused — so a table of fields keeps
 * one row height.
 *
 * @group Authoring
 */
export type ErrorPlacement = "below" | "tooltip";

/**
 * How a shown error reads: an `error` (the default — something is wrong) or a
 * `warning` (worth a look, not wrong: a rule across several fields). The app
 * decides, per field ({@link FieldProps.errorTone}) or for a region
 * ({@link FieldDefaultsProps.errorTone}); the library only carries it to the
 * implementation. Either way the field is invalid — `aria-invalid`, and
 * `check()` refuses it — the tone changes only how the error is drawn.
 *
 * @group Authoring
 */
export type ErrorTone = Extract<Tone, "error" | "warning">;

/**
 * A validator's verdict: a message, or nothing when the value is valid.
 *
 * @group Authoring
 */
export type ValidatorResult = string | null | undefined;

/**
 * Checks one value. Synchronous or asynchronous.
 *
 * Reads through `rc` **before the first `await`** are the validator's
 * dependencies: when any of them changes it runs again. Reads after it are not
 * tracked. A promise publishes when it resolves, a run superseded by a newer
 * one is dropped, and the previous message stays up until the new answer
 * lands, so nothing flickers. While a promise is outstanding the field counts
 * as pending in every enclosing validation scope, which is what a wizard's Next
 * waits for. There is no debounce; a validator that is expensive to call wraps
 * itself.
 *
 * @group Authoring
 */
export type Validator<T> = (
  value: T,
  rc: ReadContext,
) => ValidatorResult | Promise<ValidatorResult>;

/**
 * What an author writes on any field. Every field built-in takes these, plus
 * its own extras.
 *
 * @group Authoring
 */
export interface FieldProps<T> {
  /** The value this field edits. Typed navigation is `control.fields.x`. */
  field: Control<T>;
  /** The element id. Generated when absent. */
  id?: string;
  /** Hide this field: it stops validating and, under `clearHidden`, its value is cleared. */
  hidden?: FormProp<boolean | undefined>;
  /** Lock this field. Cannot unlock one a region locked. */
  disabled?: FormProp<boolean>;
  /** Make this field read-only. */
  readOnly?: FormProp<boolean>;
  /** Keep this field's value when it is hidden, whatever the form's `clearHidden` says. */
  dontClearHidden?: boolean;
  /**
   * What the field writes when it clears itself — hidden under `clearHidden`,
   * or a select whose options moved away from its value. Default `undefined`,
   * which is legacy's and what a JSON form gets; a server that wants `null`
   * or `""` for an empty answer says so here, and the value type no longer
   * has to admit `undefined` for clearing's sake. `defaultValue` refills a
   * field cleared this way, but not the same value typed by the user.
   */
  clearTo?: T;
  /**
   * Written into the field while it is shown, not pending, and its value is
   * `undefined` (`null` counts as a value). With `clearHidden` the two form a
   * cycle — hide, cleared, show, defaulted again — so a section that reappears
   * comes back in its initial state. Never applied by a boundary that does not
   * write, such as {@link DisplayOnlyField}.
   */
  defaultValue?: FormProp<T>;
  /** The label. */
  label?: FormProp<ReactNode>;
  /**
   * Keep the label as the field's accessible name, but do not draw it — for a
   * field whose words are already on screen, such as a text input revealed
   * under the switch that names it. The label is still required for a name:
   * a field without one has none.
   */
  hideLabel?: FormProp<boolean>;
  /**
   * Draw the label beside the control, or above it, over any
   * {@link FieldDefaults} — for one field that differs from its region.
   * Unset: the nearest `FieldDefaults` decides, else the implementation
   * (above).
   */
  orientation?: FormProp<FieldOrientation | undefined>;
  /**
   * Reject an empty value. A flag, never baked into `label`: the
   * implementation draws the marker, and the control carries
   * `aria-required`.
   *
   * The marker is `aria-hidden`, so the field's accessible name is exactly
   * its label. In tests, find the field by role and name
   * (`getByRole("textbox", { name: "First Name" })`). A query that matches a
   * label element's raw text, such as Playwright's
   * `getByLabel(…, { exact: true })`, also sees the marker and finds nothing.
   */
  required?: FormProp<boolean>;
  /** The message for an empty required value. */
  requiredMessage?: FormProp<string>;
  /**
   * Validators for this field's value. A record keys each one, so each
   * publishes and clears independently; a bare function is keyed per
   * boundary (`default@<id>`), so it never claims the plain `default` key a
   * host's server errors usually arrive under. That key is reserved: a
   * record's `default` is the bare function by another name, under the same
   * per-boundary key.
   */
  validate?: Validator<T> | Record<string, Validator<T>>;
  /** Help shown with the field. */
  helpText?: FormProp<ReactNode>;
  /**
   * Where the help is drawn: `below` the control (the default), or behind a
   * button at the label's end (`labelEnd`) — an info icon whose help opens on
   * demand. Either way the help is the control's description, so assistive
   * technology reads it with the field.
   */
  helpPlacement?: FormProp<HelpPlacement>;
  /**
   * Where the error is drawn: `below` the control (the default), or in a
   * `tooltip` on the control, shown while it is hovered or focused — for a
   * table of fields that keeps one row height. Either way the error is the
   * control's description and the control is invalid, so assistive
   * technology reads it with the field. Unset: the nearest
   * {@link FieldDefaults}' `errorPlacement`, so a whole table opts in once.
   */
  errorPlacement?: FormProp<ErrorPlacement | undefined>;
  /**
   * How the error reads while one shows: `error` or `warning` — see
   * {@link ErrorTone}. Wins over the nearest {@link FieldDefaults}'
   * `errorTone` rule; unset (or `undefined`), that rule decides, else
   * `error`. Derive it to follow the data:
   * `errorTone={(rc) => isWarning(rc.getErrors(fields.distance)) ? "warning" : undefined}`.
   */
  errorTone?: FormProp<ErrorTone | undefined>;
  /**
   * Words on the `labelEnd` help button, beside its icon: a trigger that says what
   * it is ("Why do we ask?"). They are the button's name, in place of "Help: ‹label›".
   * Without `labelEnd` help there is no button to put them on.
   */
  helpLabel?: FormProp<ReactNode>;
  /**
   * Content at the control's leading edge, inside its frame: an icon by name,
   * or words such as a unit ({@link IconSpec}).
   */
  startIcon?: FormProp<IconSpec>;
  /** Content at the control's trailing edge, inside its frame. */
  endIcon?: FormProp<IconSpec>;
  /**
   * A named look the implementation's theme resolves for this boundary, every
   * part of it (shell, control, label, text). A name the theme does not know draws the base look,
   * with a warning in development. See `docs/FORMS-V2-LOOKS.md`.
   */
  look?: FormProp<LookName | readonly LookName[] | undefined>;
  /**
   * CSS for the control, for the rare case a look does not cover: a portable
   * subset, what means the same on the web and on React Native. Applied after
   * the look, so it wins.
   */
  style?: FormProp<PortableStyle | undefined>;
  /** CSS for the wrapper around label, control, help and error, as `style`. */
  shellStyle?: FormProp<PortableStyle | undefined>;
}

/**
 * What a field implementation receives: flat and resolved, so it spreads onto
 * a shell. The boundary has already registered validators, folded the locks
 * and decided whether an error shows.
 *
 * Props that are not part of the contract — a widget's own extras — arrive
 * **unresolved**, as the author wrote them, and the implementation resolves
 * them with `getProp` in its own window. The boundary cannot resolve them
 * for it: it cannot tell a derived value `(rc) => T` from a callback.
 *
 * @group Implementations
 */
export interface FieldRenderProps<T> {
  /** The bound control. */
  field: Control<T>;
  /** The element id, generated when the author gave none. */
  id: string;
  /** The label. */
  label?: ReactNode;
  /** The label names the control but is not drawn — see {@link FieldShellProps.hideLabel}. */
  hideLabel?: boolean;
  /** Draw the required marker. */
  required: boolean;
  /**
   * The error to show now, or nothing: once the field is touched, the first
   * failure of **this field's own rules**, or an error on the data that no
   * rule wrote (a server rejection). Not a rule another boundary over the
   * same control applies — a field without `required` never shows "Please
   * enter a value" because a field elsewhere requires the same value.
   *
   * A server rejection goes away when the user edits the value because core
   * clears every error on a control when its value is written — not because
   * of anything here. A control created with `keepErrors` keeps it; until the
   * host clears it, the field shows it and `check()` refuses every submit.
   *
   * Like any error it shows only once the field is touched. A server error
   * set on a field the user never left — Enter pressed in it — waits for a
   * touch: a host applying server errors touches the fields it sets them on.
   *
   * A host clears its **own** keys (`setError(c, "default", null)`), not
   * `clearErrors()`: that also takes the rule errors the boundaries published
   * onto the data, so the data reads valid until each rule next runs. The
   * field still shows them (it reads its own verdict), but code reading the
   * data's validity is misled.
   */
  error?: ReactNode;
  /** Help shown with the field. */
  helpText?: ReactNode;
  /** Where the help is drawn — see {@link FieldShellProps.helpPlacement}. */
  helpPlacement?: HelpPlacement;
  /**
   * Where the error is drawn — see {@link FieldShellProps.errorPlacement}.
   * The field's own; unset, the nearest {@link FieldDefaults} decides in the shell.
   */
  errorPlacement?: ErrorPlacement;
  /**
   * How {@link error} reads — see {@link ErrorTone}. Set only while an error
   * shows, so `undefined` whenever `error` is; resolved already (the field's
   * own, else the nearest {@link FieldDefaults}' rule, else `error`). Hand it
   * to the shell and the frame.
   */
  errorTone?: ErrorTone;
  /** The words on the help button — see {@link FieldShellProps.helpLabel}. */
  helpLabel?: ReactNode;
  /** Content at the control's leading edge: draw a name with {@link useDrawIcon}. */
  startIcon?: IconSpec;
  /** Content at the control's trailing edge. */
  endIcon?: IconSpec;
  /** Inside an inline container: draw a bare inline element, no shell. */
  inline?: boolean;
  /** The look the form named, for the theme to resolve; the base look when it names none. */
  look?: LookRef;
  /** CSS for the control, applied after the look. */
  style?: PortableStyle;
  /** CSS for the wrapper around label, control, help and error, applied after the look. */
  shellStyle?: PortableStyle;
}

/**
 * What a field boundary draws with: a component of its own, or the name of a
 * registry slot the active implementation fills.
 *
 * @group Extensions
 */
export type FieldImplSource<T, P extends object> =
  | ComponentType<FieldRenderProps<T> & P>
  | RegistrySlot;

/**
 * Properties of a field boundary rather than of any one use of it.
 *
 * @group Extensions
 */
export interface FieldBoundaryOptions<T = unknown, P = {}> {
  /**
   * `false` for a widget that only shows its value. The boundary then never
   * writes the data it binds — no `clearHidden`, no `defaultValue` — whatever
   * the form says. A property of the boundary, so no caller can forget it.
   */
  writes?: boolean;
  /**
   * Rules a widget's own props imply, registered by the boundary beside the
   * author's `validate` — so a constraint the widget enforces as it is used
   * (a `maxLength` cap) and the message that reports a value breaking it come
   * from one prop and cannot disagree. Keyed like a `validate` record; a key
   * here wins over the same key in `validate`.
   */
  rules?: (props: P) => Record<string, Validator<T>> | undefined;
  /**
   * The values a widget's own props allow — a select's options — so the
   * boundary clears the value when the list moves away from it: listed
   * before, not now. Read through `rc`, so a derived list is followed as the
   * data moves. Return `undefined` for "nothing to judge yet": no list, or
   * one pending.
   */
  allowed?: (props: P, rc: ReadContext) => ((value: T) => boolean) | undefined;
}

/**
 * Build a field component. The boundary it returns resolves every
 * {@link FormProp}, narrows presence and the locks, registers the validators
 * (so no implementation can drop one) and judges them into its validation
 * scope, runs `clearHidden` and `defaultValue` on its own binding, and hands
 * `source` a {@link FieldRenderProps}. Props
 * outside the contract pass through to `source` untouched.
 *
 * This is how a third-party widget becomes a field: it gets the label, help,
 * error, locks, validation and design mode by being built this way, not by
 * reimplementing them.
 *
 * @group Extensions
 */
export function fieldRenderer<T, P extends object = {}>(
  source: FieldImplSource<T, P>,
  options?: FieldBoundaryOptions<T, P>,
): (props: FieldProps<T> & P) => Rendered {
  const writes = options?.writes !== false;
  function FieldBoundary(props: FieldProps<T> & P): Rendered {
    const { rc, rendered } = useReactive();
    const renderers = useRenderers();
    const ctx = useControlContext();
    const autoId = useId();
    const { field: control, dontClearHidden, validate } = props;
    const id = props.id ?? autoId;

    const scope = useBoundScope(props);
    const presence = scope.presence(rc);
    const required = getProp(rc, props.required) ?? false;
    const requiredMessage =
      getProp(rc, props.requiredMessage) ?? "Please enter a value";

    // Validates only while shown and decided: a `hidden` still pending does
    // not report yet. Registration and the verdict live here, so they happen
    // whether or not the field is on screen — an inactive tab still reports.
    const cfg = useMirror({
      active: presence !== "hidden" && !hiddenPending(rc, props.hidden),
      required,
      requiredMessage,
    });
    const vscope = useValidationScope();
    const verdict = useControl<unknown>(undefined);
    const implied = options?.rules?.(props);
    useFieldValidation(
      control,
      implied ? withRules(validate, implied, id) : validate,
      cfg,
      vscope,
      id,
      verdict,
    );
    useEffect(
      () => vscope?.register(verdict, control, cfg),
      [vscope, verdict, control, cfg],
    );

    // The boundary that bound the data is the only thing that knows what to
    // clear: each clears its own binding when it becomes hidden.
    const clear =
      writes && presence === "hidden" && scope.clearHidden && !dontClearHidden;
    const cleared: ClearedTo = useRef(undefined);
    useClearHidden(control, clear, props.clearTo, cleared);
    useDefaultValue(
      control,
      props.defaultValue,
      scope,
      writes,
      props.hidden,
      cleared,
    );
    const allowed = options?.allowed;
    useRestrictToAllowed(
      control,
      (r) => allowed?.(props, r),
      scope,
      writes && !!allowed,
      props.hidden,
      props.clearTo,
      cleared,
    );

    const state = boundaryState(rc, control as Control<unknown>, scope);
    // The field shows its verdict — its own rules and the errors no rule
    // claims — the same judgement its validation scope makes.
    const own = [...new Set(Object.values(rc.getErrors(verdict)).filter(Boolean))];
    const error = state.touched && own.length ? own[0] : undefined;
    const defaults = useFieldDefaults();
    // Only while an error shows: the app's rule is not asked otherwise.
    const errorTone: ErrorTone | undefined = error
      ? (getProp(rc, props.errorTone) ??
        defaults?.errorTone?.(control as Control<unknown>, rc) ??
        "error")
      : undefined;

    const renderProps: FieldRenderProps<T> = {
      field: control,
      id,
      label: getProp(rc, props.label),
      hideLabel: getProp(rc, props.hideLabel) || undefined,
      required,
      error,
      errorTone,
      helpText: getProp(rc, props.helpText),
      helpPlacement: getProp(rc, props.helpPlacement),
      errorPlacement: getProp(rc, props.errorPlacement),
      helpLabel: getProp(rc, props.helpLabel),
      startIcon: getProp(rc, props.startIcon),
      endIcon: getProp(rc, props.endIcon),
      inline: scope.inline,
      look: getProp(rc, props.look),
      style: getProp(rc, props.style),
      shellStyle: getProp(rc, props.shellStyle),
    };
    const Impl = resolveImpl(source as ComponentType<never>, renderers);
    const Visibility = visibilityFor(renderers, scope);
    const body = republish(
      <FormScopeProvider scope={scope}>
        {props.orientation === undefined ? (
          <Impl {...renderProps} {...extraProps(props, fieldContractKeys)} />
        ) : (
          // Only around a field that names one, so a field that doesn't
          // renders exactly as before.
          <FieldOrientationScope orientation={getProp(rc, props.orientation)}>
            <Impl {...renderProps} {...extraProps(props, fieldContractKeys)} />
          </FieldOrientationScope>
        )}
      </FormScopeProvider>,
      state.disabled,
      state.readOnly,
    );
    // `silent` keeps the widget mounted; its container hides it.
    return rendered(
      designChrome(
        <Visibility visible={presence !== "hidden"}>{body}</Visibility>,
        scope.designMode,
      ),
    );
  }
  FieldBoundary.displayName = boundaryName(
    "FieldBoundary",
    source as ComponentType<never>,
  );
  return bailout(FieldBoundary);
}

/** The author's `validate` with a widget's implied rules merged over it. */
function withRules<T>(
  validate: Validator<T> | Record<string, Validator<T>> | undefined,
  rules: Record<string, Validator<T>>,
  owner: string,
): Record<string, Validator<T>> {
  return { ...validatorEntries(validate, owner), ...rules };
}
