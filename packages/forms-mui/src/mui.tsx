import {
  createContext,
  useContext,
  useId,
  useMemo,
  useState,
  type CSSProperties,
  type FocusEvent,
  type ReactNode,
  type Ref,
} from "react";
import Checkbox from "@mui/material/Checkbox";
import CircularProgress from "@mui/material/CircularProgress";
import { useTheme, type SxProps, type Theme } from "@mui/material/styles";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormHelperText from "@mui/material/FormHelperText";
import FormLabel from "@mui/material/FormLabel";
import InputAdornment from "@mui/material/InputAdornment";
import InputLabel from "@mui/material/InputLabel";
import OutlinedInput from "@mui/material/OutlinedInput";
import Box from "@mui/material/Box";
import Accordion from "@mui/material/Accordion";
import AccordionSummary from "@mui/material/AccordionSummary";
import AccordionDetails from "@mui/material/AccordionDetails";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Button from "@mui/material/Button";
import MuiTabList from "@mui/material/Tabs";
import MuiTab from "@mui/material/Tab";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";
import FormGroup from "@mui/material/FormGroup";
import Stack from "@mui/material/Stack";
import Step from "@mui/material/Step";
import StepLabel from "@mui/material/StepLabel";
import Stepper from "@mui/material/Stepper";
import Typography from "@mui/material/Typography";
import MuiLink from "@mui/material/Link";
import MuiTooltip from "@mui/material/Tooltip";
import MuiDialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import CssBaseline from "@mui/material/CssBaseline";
import { useReactive, type Rendered } from "@rx-controls/react";
import {
  countText,
  fieldCountId,
  describedBy,
  fieldErrorId,
  fieldLabelId,
  fieldHelpId,
  getProp,
  useFieldShell,
  useDisplayValue,
  type DisplayOnlyRenderProps,
  useInputFrame,
  Action,
  StandardActionIds,
  useCheckbox,
  useSelectController,
  useMultiSelectController,
  useTextInput,
  type ControlSlotProps,
  type ActionRenderProps,
  type HtmlDisplayRenderProps,
  type IconDisplayRenderProps,
  type TextDisplayRenderProps,
  type Tone,
  type CheckboxRenderProps,
  type SelectRenderProps,
  type RadioRenderProps,
  type CheckListRenderProps,
  type FieldShellProps,
  type FormRenderers,
  type FrameState,
  type InputFrameProps,
  type TabsRenderProps,
  type GroupRenderProps,
  type WizardRenderProps,
  type DialogRenderProps,
  type DisclosureRenderProps,
  type TextFieldRenderProps,
  type PortableStyle,
  lookNames,
  NO_LOOK_STATE,
  type LookState,
  type LookRef,
  type RichTextRenderProps,
  helpButtonName,
  type ImageDisplayRenderProps,
  type IconSpec,
  type FeedRenderProps,
  useDateInput,
  dateModeOf,
  toBrowserDateValue,
  fromBrowserDateValue,
  plainText,
} from "@rx-controls/forms-react";
import {
  ContentsRegion,
  RichTextDom,
  ImageDom,
  useLookLayers,
  pickLooks,
  lookAttr,
  type GroupLookStyle,
  Inline,
  ElementsList,
  DefaultVisibility,
  FormElement,
  DisplayShell,
  noContent,
  onFocusLeave,
  optionKeys,
  RequiredNote,
  requiredDescribedBy,
  labelEndHelp,
  errorTooltip,
  useTooltipTrigger,
  visuallyHiddenStyle,
  mergeCss,
  portableCss,
  useLookWidth,
  webIcon,
  FeedList,
  drawDateInput,
  useHtmlLookFallback,
  hideInactive,
  type LookPartName,
} from "@rx-controls/forms-html/shared";
import { useHtmlTheme } from "@rx-controls/forms-html";
import {
  useMuiLooks,
  type MuiFieldLook,
  type MuiFieldPart,
  type MuiStyle,
  type MuiTabsLook,
} from "./looks.js";

/** A portable style as inline CSS, its colour tokens from the html theme. */
function useCss(): (s: PortableStyle | undefined) => CSSProperties | undefined {
  const { tokens } = useHtmlTheme();
  return (s) => portableCss(s, tokens.colors);
}

/**
 * The one thing the library survey predicted would need a private channel: MUI's
 * `OutlinedInput` needs the label text a second time to cut the notch in its
 * own border, and the contract deliberately does not carry it. Shell and frame
 * always come from the same implementation, so the implementation owns this.
 */
const MuiLabelContext = createContext<ReactNode>(null);

/**
 * The look a field was given, for its shell and its frame: they are drawn by
 * components the field does not own (a host may replace either), so, like the
 * label, it travels privately — set by the field, read by the pair.
 */
type ResolvedFieldLook = { [P in keyof MuiFieldLook]?: SxProps<Theme> };
/** The html look's classes on the same elements (see `useHtmlLookFallback`). */
type FieldLookClasses = { [P in keyof MuiFieldLook]?: string };
const MuiFieldLookContext = createContext<{
  look?: ResolvedFieldLook;
  classes?: FieldLookClasses;
  attr?: string;
}>({});

/** The html look's parts each of a field's elements carries. */
const HTML_FIELD_PARTS: Record<keyof MuiFieldLook, LookPartName | LookPartName[]> = {
  shell: "shell",
  label: ["label", "labelText"],
  control: "control",
  text: "text",
};

/** Properties a bare number means as it is, not as px (React's own list, the ones a look sets). */
const UNITLESS: ReadonlySet<string> = new Set(["lineHeight", "fontWeight", "opacity", "zIndex", "flex", "flexGrow", "flexShrink", "order"]);

/**
 * An inline style as `sx`, to lay under MUI's own look: a number is px, as
 * React reads it, where `sx` would take it as theme spacing or a fraction.
 */
function cssSx(style: CSSProperties | undefined): SxProps<Theme> | undefined {
  if (!style) return undefined;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(style))
    out[k] = typeof v === "number" && !UNITLESS.has(k) ? `${v}px` : v;
  return out as SxProps<Theme>;
}

/** A style part's function form is given the theme and the state; nothing else. */
const isFn = (v: unknown): v is (...a: never[]) => unknown => typeof v === "function";

/** An `sx` value under a selector: MUI's `sx` takes no `sx` as a nested value, so it is resolved against the theme. */
function nestSx(selector: string, sx: SxProps<Theme> | undefined): SxProps<Theme> | undefined {
  if (!sx) return undefined;
  return (theme: Theme) => {
    const one = (x: unknown): object =>
      typeof x === "function" ? (x as (t: Theme) => object)(theme) : x && typeof x === "object" ? (x as object) : {};
    return { [selector]: Array.isArray(sx) ? Object.assign({}, ...sx.map(one)) : one(sx) };
  };
}

/**
 * A look's layers merged, later over earlier: each prop the later layer names
 * replaces the earlier's, and `sx` is laid in order (MUI's own array form), so
 * a list of looks layers as it does under html.
 */
function mergeProps<T extends { sx?: SxProps<Theme> }>(layers: readonly T[]): T {
  let out = {} as T;
  for (const l of layers) out = { ...out, ...l, sx: mergeSx(out.sx, l.sx) };
  return out;
}

/** `sx` values laid in order, a later one over an earlier (MUI's own array form). */
function mergeSx(...parts: (SxProps<Theme> | false | undefined)[]): SxProps<Theme> | undefined {
  const flat = parts.flatMap((p) => (p ? (Array.isArray(p) ? p : [p]) : []));
  return flat.length ? (flat as SxProps<Theme>) : undefined;
}

// TODO(errorTone): `p.errorTone === "warning"` is drawn as an error here; draw
// it in the theme's warning colours (message, border, tooltip), as forms-fluent does.
function MuiFieldShell(p: FieldShellProps) {
  const css = useCss();
  const { look: fieldLook, classes: fieldClasses, attr: fieldAttr } = useContext(MuiFieldLookContext);
  const labelClass = fieldClasses?.label;
  const legend = p.labelAs === "legend";
  const framed = p.surface === "frame";
  const hasLabel = p.label !== undefined && p.label !== null;
  // `labelEnd` help: a static label with an info button beside it — the
  // floating label has no room for one — the help in the button's tooltip
  // (on hover and on focus) and, for assistive technology, visually hidden
  // under its id. The button sits outside the label, so the field's name
  // stays its label.
  const labelEnd = labelEndHelp(p);
  // A label beside its control is a static one: MUI's floating label lives
  // inside the frame, which has no "beside".
  const beside = p.orientation === "horizontal";
  // A hidden label cuts no notch, and neither does a static one.
  const floating = framed && !legend && !labelEnd && !beside;
  const notch = floating && !p.hideLabel ? p.label : null;
  const helpButton = labelEnd && (
    <Tooltip title={p.helpText} describeChild>
      <IconButton
        size="small"
        aria-label={helpButtonName("Help", p.label, p.helpLabel)}
        sx={{ p: 0.25, fontSize: "1rem", ...(p.helpLabel != null && { borderRadius: 4, px: 1, gap: 0.5 }) }}
      >
        {webIcon({ name: "info" })}
        {p.helpLabel != null && (
          <Box component="span" sx={{ fontSize: "0.8125rem", fontWeight: 700 }}>
            {p.helpLabel}
          </Box>
        )}
      </IconButton>
    </Tooltip>
  );
  // `tooltip` error: MUI's Tooltip on the control, in the error colour; the
  // error itself stays rendered, visually hidden, under its id — the
  // control's description — so the tooltip adds nothing to the tree.
  const tooltip = errorTooltip(p);
  // The anchor stays while the placement is `tooltip`, error or not, so the
  // control keeps its node as an error comes and goes.
  const control =
    p.errorPlacement === "tooltip" ? <MuiErrorTooltip error={p.error}>{p.children}</MuiErrorTooltip> : p.children;
  const hiddenError = (
    <span id={fieldErrorId(p.id)} style={visuallyHiddenStyle}>
      {p.error}
    </span>
  );
  const withHelp = (label: ReactNode) =>
    labelEnd ? (
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
        {label}
        {helpButton}
      </Box>
    ) : (
      label
    );
  return (
    <MuiLabelContext.Provider value={notch}>
      <FormControl
        fullWidth
        error={!!p.error}
        required={p.required}
        disabled={p.disabled}
        className={fieldClasses?.shell}
        style={css(p.style)}
        data-look={fieldAttr}
        // Label beside the control — a settings row, its control at the end.
        sx={mergeSx(
          p.orientation === "horizontal" && {
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            columnGap: 1,
            // Help, error and count on a line of their own, under the row.
            "& > .MuiFormHelperText-root": { flexBasis: "100%" },
          },
          fieldLook?.shell,
        )}
      >
        {hasLabel && p.hideLabel ? (
          // Named, not drawn: a plain label, visually hidden, never wrapping.
          <>
            {legend ? (
              <div id={fieldLabelId(p.id)} style={visuallyHiddenStyle}>
                {p.label}
              </div>
            ) : (
              <label
                htmlFor={p.id}
                id={fieldLabelId(p.id)}
                style={visuallyHiddenStyle}
              >
                {p.label}
              </label>
            )}
            {helpButton}
            {control}
          </>
        ) : hasLabel && p.labelPosition === "after" ? (
          // MUI's trailing label is a component that wraps both.
          withHelp(
            <FormControlLabel
              htmlFor={p.id}
              id={fieldLabelId(p.id)}
              className={labelClass}
              sx={fieldLook?.label}
              label={
                <>
                  {p.label}
                  {p.required && <span aria-hidden="true"> *</span>}
                </>
              }
              disabled={p.disabled}
              control={<span className="mui-control-slot">{control}</span>}
            />,
          )
        ) : (
          <>
            {!hasLabel && helpButton}
            {hasLabel &&
              (floating ? (
                <InputLabel
                  htmlFor={p.id}
                  id={fieldLabelId(p.id)}
                  className={labelClass}
                  sx={fieldLook?.label}
                >
                  {p.label}
                </InputLabel>
              ) : (
                withHelp(
                  <FormLabel
                    component={legend ? "div" : "label"}
                    id={fieldLabelId(p.id)}
                    htmlFor={legend ? undefined : p.id}
                    className={labelClass}
                    sx={fieldLook?.label}
                  >
                    {p.label}
                  </FormLabel>,
                )
              ))}
            {beside && framed ? (
              // The frame takes the rest of the row.
              <Box sx={{ flex: "1 1 12rem", minWidth: 0 }}>{control}</Box>
            ) : (
              control
            )}
          </>
        )}
        <RequiredNote
          id={p.id}
          required={p.required}
          describeRequired={p.describeRequired}
          text="Required"
        />
        {labelEnd ? (
          <>
            <span id={fieldHelpId(p.id)} style={visuallyHiddenStyle}>
              {p.helpText}
            </span>
            {p.error &&
              (tooltip ? hiddenError : <FormHelperText id={fieldErrorId(p.id)}>{p.error}</FormHelperText>)}
          </>
        ) : tooltip ? (
          hiddenError
        ) : (
          (p.error || p.helpText) && (
            <FormHelperText id={p.error ? fieldErrorId(p.id) : fieldHelpId(p.id)}>
              {p.error ?? p.helpText}
            </FormHelperText>
          )
        )}
        {p.count != null && (
          <FormHelperText id={fieldCountId(p.id)} error={!!p.countOver}>
            {p.count}
          </FormHelperText>
        )}
      </FormControl>
    </MuiLabelContext.Provider>
  );
}

/**
 * A field's error in MUI's Tooltip, anchored to a block around the control,
 * opened by `useTooltipTrigger` (hover, and focus of any kind — MUI's own
 * listener shows only on `:focus-visible`). `describeChild` and the explicit
 * `aria-describedby` / `aria-label` keep MUI from naming or describing the
 * wrapper by the tooltip: the hidden error already describes the control.
 */
function MuiErrorTooltip({ error, children }: { error: ReactNode; children: ReactNode }) {
  const [shown, handlers] = useTooltipTrigger();
  return (
    <Tooltip
      title={error ?? ""}
      open={shown && !noContent(error)}
      describeChild
      disableFocusListener
      disableHoverListener
      disableTouchListener
      arrow
      placement="bottom-start"
      slotProps={{
        tooltip: { sx: { bgcolor: "error.main", color: "error.contrastText" } },
        arrow: { sx: { color: "error.main" } },
      }}
    >
      <Box {...handlers} aria-describedby={undefined} aria-label={undefined}>
        {children}
      </Box>
    </Tooltip>
  );
}

/** One ref callback that feeds both: MUI's own on the control, and the widget's. */
function mergeRefs<T>(...refs: (Ref<T> | undefined)[]): (el: T | null) => void {
  return (el) => {
    for (const r of refs) {
      if (typeof r === "function") r(el);
      else if (r) (r as { current: T | null }).current = el;
    }
  };
}

/**
 * Module-level and stable on purpose. MUI reaches the
 * control slot through `inputComponent`, i.e. a *component type*; an inline
 * component would change identity every render and remount the input on every
 * keystroke. The render function travels as data through `inputProps` instead.
 */
function MuiSlotBridge({
  __render,
  __state,
  __controlRef,
  value: _v,
  onChange: _c,
  defaultValue: _d,
  ownerState: _o,
  ...rest
}: Record<string, any>) {
  // MUI's own ref on the control, and the widget's — one stable callback, so
  // neither is detached and reattached on every render.
  const ref = useMemo(
    () => mergeRefs(rest.ref, __controlRef),
    [rest.ref, __controlRef],
  );
  return __render({ ...rest, ref } as ControlSlotProps, __state as FrameState);
}

function MuiInputFrame(p: InputFrameProps) {
  const css = useCss();
  const { look: fieldLook, classes: fieldClasses } = useContext(MuiFieldLookContext);
  const label = useContext(MuiLabelContext);
  const [focused, setFocused] = useState(false);
  const state: FrameState = {
    focused,
    filled: !!p.filled,
    invalid: !!p.invalid,
    disabled: !!p.disabled,
    readOnly: !!p.readOnly,
    multiline: !!p.multiline,
  };
  const slot = (s: IconSpec | ((s: FrameState) => IconSpec)) =>
    webIcon(typeof s === "function" ? s(state) : s);
  const render = (cp: ControlSlotProps, s: FrameState) =>
    p.render(
      {
        ...cp,
        // The html look's text on the input itself, beside MUI's own class.
        className: [cp.className, fieldClasses?.text].filter(Boolean).join(" ") || undefined,
        "aria-required": p.required || undefined,
        onFocus: (e) => {
          cp.onFocus?.(e);
          setFocused(true);
        },
        onBlur: (e) => {
          cp.onBlur?.(e);
          setFocused(false);
        },
      },
      s,
    );
  return (
    <OutlinedInput
      id={p.id}
      label={label}
      fullWidth
      error={p.invalid}
      disabled={p.disabled}
      readOnly={p.readOnly}
      multiline={p.multiline}
      aria-describedby={p.describedBy}
      className={fieldClasses?.control}
      style={css(p.style)}
      sx={mergeSx(fieldLook?.control, nestSx("& .MuiOutlinedInput-input", fieldLook?.text))}
      // The frame never sees a value, but `InputBase` drives the label's
      // shrink state from one. `filled` is the contract addition that makes
      // this expressible.
      value={p.filled ? " " : ""}
      startAdornment={
        p.start !== undefined ? (
          <InputAdornment position="start">{slot(p.start)}</InputAdornment>
        ) : undefined
      }
      endAdornment={
        p.end !== undefined ? (
          <InputAdornment position="end">{slot(p.end)}</InputAdornment>
        ) : undefined
      }
      inputComponent={MuiSlotBridge}
      inputProps={{ __render: render, __state: state, __controlRef: p.controlRef }}
    />
  );
}

/** A field's named look, and the context value that hands it to its shell and frame. */
function useMuiFieldLook(look: LookRef | undefined, base?: Partial<LookState>) {
  const table = useMuiLooks().field;
  const found = useLookLayers("field", look, table);
  const theme = useTheme();
  // The window's width only if a part asks for it.
  const width = useLookWidth(found.some((l) => Object.values(l).some(isFn)));
  const invalid = !!base?.invalid;
  const disabled = !!base?.disabled;
  const names = lookNames(look).join("|");
  // The names' parts laid in order, a later over an earlier.
  const own = useMemo<ResolvedFieldLook | undefined>(() => {
    const layers = pickLooks(names ? names.split("|") : undefined, table);
    if (!layers.length) return undefined;
    const state: LookState = { ...NO_LOOK_STATE, invalid, disabled, width };
    const out: ResolvedFieldLook = {};
    for (const layer of layers)
      for (const [k, v] of Object.entries(layer) as [keyof MuiFieldLook, MuiFieldPart | undefined][])
        if (v !== undefined)
          out[k] = mergeSx(out[k], isFn(v) ? (v as (t: Theme, s: LookState) => SxProps<Theme>)(theme, state) : v);
    return out;
  }, [table, names, theme, width, invalid, disabled]);
  // The names MUI's looks lack, from the html looks in scope, under MUI's own.
  const html = useHtmlLookFallback("field", look, (n) => table?.[n] !== undefined, base);
  let fieldLook = own;
  let classes: FieldLookClasses | undefined;
  if (html.look) {
    fieldLook = {};
    classes = {};
    for (const k of Object.keys(HTML_FIELD_PARTS) as (keyof MuiFieldLook)[]) {
      const style = cssSx(html.style(HTML_FIELD_PARTS[k]));
      if (style || own?.[k]) fieldLook[k] = mergeSx(style, own?.[k]);
      classes[k] = html.className(HTML_FIELD_PARTS[k]);
    }
  }
  // Stable without an html look; with one, its parts are new each render.
  const lookContext = useMemo(
    () => ({ look: fieldLook, classes, attr: lookAttr(look) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fieldLook, classes, names],
  );
  const cls = (...parts: (keyof MuiFieldLook)[]) =>
    parts.map((k) => classes?.[k]).filter(Boolean).join(" ") || undefined;
  // A radio option's wrapper: the html look's `entry`, and its state's part.
  const entryClass = (selected: boolean, cls: string) =>
    html.className(["entry", selected ? "selected" : "notSelected"], cls);
  return { fieldLook, cls, entryClass, lookContext };
}

function MuiTextField(p: TextFieldRenderProps): Rendered {
  const { lookContext } = useMuiFieldLook(p.look, { invalid: !!p.error });
  const Shell = useFieldShell();
  const Frame = useInputFrame();
  const ctl = useTextInput(p.field);
  // Renderer-specific props arrive unresolved; resolve them here, in this
  // window — and before the frame's render prop, which runs in the frame's.
  const placeholder = getProp(ctl.rc, p.placeholder);
  const inputType = getProp(ctl.rc, p.inputType) ?? "text";
  // A host's date control, in place of the browser's date input (`DateInputProvider`).
  const DateControl = useDateInput();
  const dateMode = dateModeOf(inputType);
  const multiline = !!getProp(ctl.rc, p.multiline);
  const rows = getProp(ctl.rc, p.rows) ?? 3;
  const inputMode = getProp(ctl.rc, p.inputMode);
  const autoComplete = getProp(ctl.rc, p.autoComplete);
  const maxLength = getProp(ctl.rc, p.maxLength);
  const count = countText(ctl.value, getProp(ctl.rc, p.showCount), maxLength);
  const countOver = maxLength !== undefined && ctl.value.length > maxLength;
  return ctl.rendered(
    <MuiFieldLookContext.Provider value={lookContext}>
    <Shell
      widget="textfield"
      count={count}
      countOver={countOver}
      id={p.id}
      label={p.label}
      hideLabel={p.hideLabel}
      surface="frame"
      required={p.required}
      disabled={ctl.state.disabled}
      helpText={p.helpText}
      helpPlacement={p.helpPlacement}
      errorPlacement={p.errorPlacement}
      helpLabel={p.helpLabel}
      error={p.error}
      style={p.shellStyle}
    >
      <Frame
        widget="textfield"
        id={p.id}
        describedBy={describedBy({ ...p, count })}
        controlRef={ctl.elementRef}
        invalid={!!p.error}
        required={p.required}
        disabled={ctl.state.disabled}
        readOnly={ctl.state.readOnly}
        multiline={multiline}
        filled={ctl.filled}
        start={p.startIcon}
        end={p.endIcon}
        style={p.style}
        render={(slot, s) => {
          const common = {
            ...slot,
            value: ctl.value,
            placeholder,
            inputMode,
            autoComplete,
            maxLength,
            onChange: (e: { target: { value: string } }) =>
              ctl.setValue(e.target.value),
            onBlur: (e: FocusEvent<HTMLElement>) => {
              slot.onBlur?.(e);
              ctl.onBlur();
            },
          };
          if (DateControl && dateMode && !s.multiline)
            return drawDateInput(DateControl, dateMode, slot, ctl, { placeholder, className: common.className, style: common.style });
          return s.multiline ? (
            <textarea {...common} rows={rows} />
          ) : (
            dateMode ? (
              // The browser's own picker, its value converted: `datetime-local` has no zone.
              <input
                {...common}
                type={dateMode === "datetime" ? "datetime-local" : dateMode}
                value={toBrowserDateValue(dateMode, ctl.value)}
                onChange={(e: { target: { value: string } }) => ctl.setValue(fromBrowserDateValue(dateMode, e.target.value))}
              />
            ) : (
              <input {...common} type={inputType} />
            )
          );
        }}
      />
    </Shell>
    </MuiFieldLookContext.Provider>,
  );
}

/** MUI's own answer for a trailing label is a different component entirely. */
function MuiDisplayOnly(p: DisplayOnlyRenderProps): Rendered {
  const css = useCss();
  const { fieldLook, cls, lookContext } = useMuiFieldLook(p.look, { invalid: !!p.error });
  const Shell = useFieldShell();
  const ctl = useDisplayValue(p.field, p);
  // The icons either side of the value, as an adornment sits in a frame.
  const start = p.startIcon != null && (
    <InputAdornment position="start" component="span">
      {webIcon(p.startIcon)}
    </InputAdornment>
  );
  const end = p.endIcon != null && (
    <InputAdornment position="end" component="span">
      {webIcon(p.endIcon)}
    </InputAdornment>
  );
  if (p.inline)
    return ctl.rendered(
      <Typography
        id={p.id}
        component="span"
        variant="body2"
        style={css(p.style)}
      >
        {start}
        {ctl.content}
        {end}
      </Typography>,
    );
  return ctl.rendered(
    <MuiFieldLookContext.Provider value={lookContext}>
    <Shell
      widget="displayOnly"
      id={p.id}
      label={p.label}
      hideLabel={p.hideLabel}
      surface="custom"
      disabled={ctl.state.disabled}
      helpText={p.helpText}
      helpPlacement={p.helpPlacement}
      errorPlacement={p.errorPlacement}
      helpLabel={p.helpLabel}
      error={p.error}
      style={p.shellStyle}
    >
      <Typography
        id={p.id}
        variant="body1"
        className={cls("control", "text")}
        style={css(p.style)}
        sx={mergeSx(
          {
            display: "flex",
            alignItems: "center",
            ...(p.noSelection ? { userSelect: "none" } : {}),
          },
          fieldLook?.control,
          fieldLook?.text,
        )}
      >
        {start}
        {ctl.content}
        {end}
      </Typography>
    </Shell>
    </MuiFieldLookContext.Provider>,
  );
}

function MuiCheckbox(p: CheckboxRenderProps): Rendered {
  const { fieldLook, cls, lookContext } = useMuiFieldLook(p.look, { invalid: !!p.error });
  const Shell = useFieldShell();
  const ctl = useCheckbox(p.field);
  return ctl.rendered(
    <MuiFieldLookContext.Provider value={lookContext}>
    <Shell
      widget="checkbox"
      id={p.id}
      label={p.label}
      hideLabel={p.hideLabel}
      labelPosition={p.labelPosition === "before" ? "before" : "after"}
      orientation={p.labelPosition === "before" ? "horizontal" : undefined}
      surface="custom"
      required={p.required}
      disabled={ctl.state.disabled}
      helpText={p.helpText}
      helpPlacement={p.helpPlacement}
      errorPlacement={p.errorPlacement}
      helpLabel={p.helpLabel}
      error={p.error}
      style={p.shellStyle}
    >
      <Checkbox
        id={p.id}
        className={cls("control")}
        sx={fieldLook?.control}
        slotProps={{
          input: {
            ref: ctl.elementRef,
            "aria-describedby": describedBy(p),
            "aria-invalid": p.error ? true : undefined,
            "aria-required": p.required || undefined,
          },
        }}
        checked={ctl.checked}
        disabled={ctl.state.disabled || ctl.state.readOnly}
        onChange={(e) => ctl.setChecked(e.target.checked)}
        onBlur={ctl.onBlur}
      />
    </Shell>
    </MuiFieldLookContext.Provider>,
  );
}

/** A tab strip's look from MUI's looks: each element's style, resolved against the MUI theme. */
function useTabsStyle(look: LookRef | undefined): { [K in keyof MuiTabsLook]?: CSSProperties } {
  const theme = useTheme();
  const tabs = useMuiLooks().tabs;
  const found = useLookLayers("tabs", look, tabs);
  const width = useLookWidth(found.some((l) => Object.values(l).some(isFn)));
  const state: LookState = { ...NO_LOOK_STATE, width };
  const part = (k: keyof MuiTabsLook): CSSProperties | undefined => {
    const layers = found
      .map((l) => (typeof l[k] === "function" ? (l[k] as Function)(theme, state) : l[k]))
      .filter(Boolean);
    return layers.length ? Object.assign({}, ...layers) : undefined;
  };
  return {
    container: part("container"),
    list: part("list"),
    tab: part("tab"),
    selected: part("selected"),
    panel: part("panel"),
  };
}

function MuiTabs(p: TabsRenderProps) {
  const css = useCss();
  const theme = useTheme();
  const id = useId();
  const tabId = (key: string) => `${id}-tab-${key}`;
  const panelId = (key: string) => `${id}-panel-${key}`;
  const tabs = useMuiLooks().tabs;
  const own = useTabsStyle(p.look);
  // The names MUI's looks lack, from the html looks in scope, under MUI's own.
  const html = useHtmlLookFallback("tabs", p.look, (n) => tabs?.[n] !== undefined);
  const tabCss = css(p.tabStyle);
  return (
    <Box
      sx={p.hidden ? { display: "none" } : undefined}
      className={html.className("control")}
      style={mergeCss(html.style("control"), own.container, css(p.style))}
      data-look={lookAttr(p.look)}
    >
      <MuiTabList
        value={p.activeKey}
        onChange={(_, v) => p.setActive(v as string)}
        sx={{ borderBottom: 1, borderColor: "divider", mb: 2 }}
        className={html.className("list")}
        style={mergeCss(html.style("list"), own.list)}
      >
        {/* A hidden tab stays a child, styled away: changing the children
            makes MUI re-measure the strip. */}
        {p.items.map((i) => {
          const state = i.active ? "selected" : "notSelected";
          const styled = mergeCss(
            html.style(["entry", state, "text"]),
            own.tab,
            i.active ? own.selected : undefined,
            tabCss,
          );
          return (
            <MuiTab
              key={i.key}
              value={i.key}
              label={i.title}
              id={tabId(i.key)}
              aria-controls={panelId(i.key)}
              className={html.className(["entry", state, "text"])}
              // Laid over the look and the author's style: an invalid tab
              // is marked only by its colour, and a hidden one stays away.
              style={
                styled || i.invalid
                  ? {
                      ...styled,
                      ...(i.invalid ? { color: theme.palette.error.main } : {}),
                      ...(i.hidden ? { display: "none" } : {}),
                    }
                  : undefined
              }
              data-invalid={i.invalid ? "" : undefined}
              sx={{
                ...(i.invalid ? { color: "error.main" } : {}),
                ...(i.hidden ? { display: "none" } : {}),
              }}
            />
          );
        })}
      </MuiTabList>
      {/* MUI leaves panel rendering to the caller, which is exactly what
          `silent` needs — every panel mounted, the inactive ones drawing
          nothing of their own accord. */}
      {p.items.map((i) => (
        <Box
          key={i.key}
          id={panelId(i.key)}
          role="tabpanel"
          aria-labelledby={i.hidden ? undefined : tabId(i.key)}
          className={html.className("panel")}
          style={hideInactive(mergeCss(html.style("panel"), own.panel, css(p.panelStyle)), i.active)}
          sx={{ display: i.active ? undefined : "none" }}
        >
          {i.content}
        </Box>
      ))}
    </Box>
  );
}

/** The three emphases as MUI's own button variants. */
const emphasis = { primary: "contained", secondary: "outlined", link: "text", group: "text" } as const;

/** The `group` emphasis: no button, only a pressable wrapper around its children. */
const groupSx = {
  p: 0,
  minWidth: 0,
  textTransform: "none",
  justifyContent: "flex-start",
  textAlign: "left",
  color: "inherit",
  "&:hover": { backgroundColor: "transparent" },
} as const;

function MuiAction(p: ActionRenderProps) {
  const css = useCss();
  const table = useMuiLooks().action;
  const { sx: namedSx, ...named } = mergeProps(useLookLayers("action", p.look, table, (n) => n in emphasis));
  // The names MUI's looks lack, from the html looks in scope, under MUI's own.
  const html = useHtmlLookFallback(
    "action",
    p.look,
    (n) => n in emphasis || table?.[n] !== undefined,
    { disabled: !!p.disabled },
  );
  const builtin = lookNames(p.look)
    .map((n) => emphasis[n as keyof typeof emphasis])
    .filter(Boolean)
    .pop();
  return (
    <DisplayShell inline={true} kind="action" style={css(p.shellStyle)}>
      <Button
        variant={builtin ?? "outlined"}
        size="small"
        {...named}
        {...html.pointer}
        className={html.className("control")}
        sx={mergeSx(
          lookNames(p.look).includes("group") && groupSx,
          cssSx(html.style("control")),
          namedSx,
        )}
        data-look={lookAttr(p.look)}
        style={css(p.style)}
        disabled={p.disabled}
        loading={p.busy}
        startIcon={
          (p.iconPlacement ?? "before") === "before" ? webIcon(p.icon) : undefined
        }
        endIcon={p.iconPlacement === "after" ? webIcon(p.icon) : undefined}
        type={p.submit ? "submit" : "button"}
        onClick={(e) => {
          if (p.submit) e.preventDefault();
          p.onClick();
        }}
        aria-label={
          p.accessibleName ||
          (p.iconPlacement === "replace" ? plainText(p.text) || undefined : undefined)
        }
        aria-expanded={p.expanded}
      >
        {p.iconPlacement === "replace"
          ? webIcon(p.icon)
          : (p.children ?? (
              <span className={html.className("text")} style={html.style("text")}>
                {p.text}
              </span>
            ))}
      </Button>
    </DisplayShell>
  );
}

/** A tone's colour from the MUI palette, inherited by the text inside. */
/**
 * A titled group: the shared region, its title set in MUI's type scale. The
 * variant is chosen for a form section, not from the outline level — MUI's
 * `h2` is 60px — which is MUI's own convention: the variant for the look, the
 * element (here a `role="heading"` at the outline's level) for the meaning.
 */
/** A heading's type at an outline level: a group title's, and a heading display's. */
function useHeadingType(level: number) {
  const t = useTheme();
  const type = level <= 2 ? t.typography.h6 : t.typography.subtitle1;
  return {
    fontFamily: type.fontFamily,
    fontSize: type.fontSize,
    lineHeight: type.lineHeight,
    letterSpacing: type.letterSpacing,
    fontWeight: t.typography.fontWeightMedium,
    color: t.palette.text.primary,
  };
}

/** A group's look as styles, each resolved against the MUI theme. */
function useGroupStyle(look: LookRef | undefined): GroupLookStyle | undefined {
  const theme = useTheme();
  const group = useMuiLooks().group;
  const found = pickLooks(look, group);
  const width = useLookWidth(found.some((l) => Object.values(l).some(isFn)));
  if (!found.length) return undefined;
  const state: LookState = { ...NO_LOOK_STATE, width };
  const part = (k: "wrapper" | "title" | "body") => {
    const layers = found.map((l) => (typeof l[k] === "function" ? (l[k] as Function)(theme, state) : l[k])).filter(Boolean);
    return layers.length ? Object.assign({}, ...layers) : undefined;
  };
  return { wrapper: part("wrapper"), title: part("title"), body: part("body") };
}

/** The image as DOM, a look's style resolved against the MUI theme. */
function MuiImage(p: ImageDisplayRenderProps) {
  const theme = useTheme();
  const images = useMuiLooks().image;
  const toneStyle = useToneStyle(p.tone);
  const width = useLookWidth(lookNames(p.look).some((n) => isFn(images?.[n])));
  const state: LookState = { ...NO_LOOK_STATE, width };
  return (
    <ImageDom
      {...p}
      toneStyle={toneStyle}
      lookStyle={(v) => {
        const s = images?.[v];
        return typeof s === "function" ? s(theme, state) : s;
      }}
    />
  );
}

/** Rich text as DOM, its links MUI's own. */
function MuiRichText(p: RichTextRenderProps) {
  return (
    <RichTextDom
      {...p}
      link={(n, ch, k) => (
        <MuiLink key={k} href={n.href} target={n.target} rel={n.target === "_blank" ? "noopener noreferrer" : undefined}>
          {ch}
        </MuiLink>
      )}
    />
  );
}

/** Whether MUI's group looks hold a name: its own look, not the html theme's. */
function useOwnGroupLook(): (name: string) => boolean {
  const group = useMuiLooks().group;
  return (n) => group?.[n] !== undefined;
}

function MuiInline(p: GroupRenderProps) {
  return <Inline {...p} lookStyle={useGroupStyle(p.look)} ownLook={useOwnGroupLook()} />;
}

function MuiContents(p: GroupRenderProps) {
  const t = useTheme();
  const heading = useHeadingType(p.headingLevel ?? 2);
  return (
    <ContentsRegion
      {...p}
      lookStyle={useGroupStyle(p.look)}
      ownLook={useOwnGroupLook()}
      // The body's default layout: spacing is the container's, as under html,
      // so a display or a nested region is spaced like a field.
      layoutStyle={{
        display: "flex",
        flexDirection: "column",
        gap: t.spacing(1),
      }}
      titleStyle={{ ...heading, marginBottom: t.spacing(1) }}
    />
  );
}

function useToneStyle(tone: Tone | undefined): CSSProperties | undefined {
  const theme = useTheme();
  return tone ? { color: theme.palette[tone].main } : undefined;
}

function MuiText(p: TextDisplayRenderProps) {
  const css = useCss();
  const toneStyle = useToneStyle(p.tone);
  const { rc, rendered } = useReactive();
  const content = getProp(rc, p.text) ?? p.children;
  // A heading by role, in a group title's type at this level.
  const heading = !p.inline && !!getProp(rc, p.heading);
  const headingType = useHeadingType(p.headingLevel);
  const texts = useMuiLooks().text;
  const { sx: lookSx, ...look } = mergeProps(useLookLayers("text", p.look, texts));
  const html = useHtmlLookFallback("text", p.look, (n) => texts?.[n] !== undefined);
  // The look's sx over the heading's type, not in place of it; the html look's between.
  const sx = [
    heading ? { ...headingType, ...(p.tone ? { color: "inherit" } : {}) } : {},
    cssSx(html.style(["control", "text"])) ?? {},
    ...(Array.isArray(lookSx) ? lookSx : [lookSx]),
  ];
  return rendered(
    <DisplayShell
      inline={p.inline}
      tone={p.tone}
      announce={p.announce}
      regionOnly={p.regionOnly || noContent(content)}
      style={mergeCss(toneStyle, css(p.shellStyle))}
    >
      <Typography
        variant="body2"
        {...look}
        component={p.inline ? "span" : heading ? "div" : "p"}
        className={html.className(["control", "text"])}
        style={css(p.style)}
        {...(heading ? { role: "heading", "aria-level": p.headingLevel } : {})}
        sx={sx}
        data-look={lookAttr(p.look)}
      >
        <span>
          {content}
        </span>
      </Typography>
    </DisplayShell>,
  );
}

/** MUI makes the name visible through its own Tooltip — its call, not the contract's. */
function MuiIcon(p: IconDisplayRenderProps) {
  const css = useCss();
  const toneStyle = useToneStyle(p.tone);
  const { rc, rendered } = useReactive();
  const theme = useTheme();
  const icons = useMuiLooks().icon;
  const looks = useLookLayers("icon", p.look, icons);
  const html = useHtmlLookFallback("icon", p.look, (n) => icons?.[n] !== undefined);
  const width = useLookWidth(looks.some(isFn));
  const look = Object.assign(
    {},
    ...looks.map((l) => (typeof l === "function" ? l(theme, { ...NO_LOOK_STATE, width }) : l)),
  );
  const glyph = (
    <Typography
      component="span"
      role={p.accessibleName ? "img" : undefined}
      aria-label={p.accessibleName}
      aria-hidden={p.accessibleName ? undefined : true}
      className={html.className(["control", "text", "icon"])}
      style={css(p.style)}
      data-look={lookAttr(p.look)}
      sx={mergeSx({ fontSize: 24, lineHeight: 1 }, cssSx(html.style(["control", "text", "icon"])), look)}
    >
      {webIcon(getProp(rc, p.icon), false)}
    </Typography>
  );
  return rendered(
    <DisplayShell
      inline={true}
      tone={p.tone}
      announce={p.announce}
      regionOnly={p.regionOnly}
      style={mergeCss(toneStyle, css(p.shellStyle))}
    >
      {p.accessibleName ? (
        <MuiTooltip title={p.accessibleName}>{glyph}</MuiTooltip>
      ) : (
        glyph
      )}
    </DisplayShell>,
  );
}

function MuiHtml(p: HtmlDisplayRenderProps) {
  const css = useCss();
  const toneStyle = useToneStyle(p.tone);
  const { rc, rendered } = useReactive();
  const html = getProp(rc, p.html);
  return rendered(
    <DisplayShell
      inline={p.inline}
      tone={p.tone}
      announce={p.announce}
      regionOnly={p.regionOnly || noContent(html)}
      style={mergeCss(toneStyle, css(p.shellStyle))}
    >
      <Typography
        variant="body2"
        component="div"
        style={css(p.style)}
        dangerouslySetInnerHTML={{ __html: html ?? "" }}
      />
    </DisplayShell>,
  );
}

function MuiSelect(p: SelectRenderProps): Rendered {
  const { fieldLook, cls, lookContext } = useMuiFieldLook(p.look, { invalid: !!p.error });
  const Shell = useFieldShell();
  const ctl = useSelectController(p.field, p.options);
  const keys = optionKeys(ctl.options);
  return ctl.rendered(
    <MuiFieldLookContext.Provider value={lookContext}>
    <Shell
      widget="select"
      id={p.id}
      label={p.label}
      hideLabel={p.hideLabel}
      surface="frame"
      required={p.required}
      disabled={ctl.state.disabled}
      helpText={p.helpText}
      helpPlacement={p.helpPlacement}
      errorPlacement={p.errorPlacement}
      helpLabel={p.helpLabel}
      error={p.error}
      style={p.shellStyle}
    >
      {/* MUI's Select draws its own outlined input, so it takes the label
          text directly rather than going through the frame's context. */}
      <Select
        inputRef={ctl.elementRef}
        className={cls("control")}
        sx={mergeSx(fieldLook?.control, nestSx("& .MuiSelect-select", fieldLook?.text))}
        id={p.id}
        label={p.hideLabel || labelEndHelp(p) ? undefined : p.label}
        labelId={p.label != null ? fieldLabelId(p.id) : undefined}
        // The html look's text on the element that shows the value, as MUI's own text part.
        SelectDisplayProps={{ "aria-describedby": describedBy(p), className: cls("text") }}
        startAdornment={
          p.startIcon != null ? (
            <InputAdornment position="start">{webIcon(p.startIcon)}</InputAdornment>
          ) : undefined
        }
        endAdornment={
          p.endIcon != null ? (
            <InputAdornment position="end">{webIcon(p.endIcon)}</InputAdornment>
          ) : undefined
        }
        value={ctl.stringValue}
        displayEmpty
        disabled={ctl.state.disabled || ctl.state.readOnly}
        onChange={(e) => ctl.setFromString(String(e.target.value))}
        onBlur={ctl.onBlur}
      >
        {/* A required select with a value has no way back to empty. */}
        {(!p.required || ctl.stringValue === "") && (
          <MenuItem value="">
            <em>{getProp(ctl.rc, p.placeholder) ?? "—"}</em>
          </MenuItem>
        )}
        {ctl.options.map((o, i) => (
          <MenuItem
            key={keys[i]}
            value={String(o.value)}
            disabled={o.disabled}
          >
            {o.name}
          </MenuItem>
        ))}
      </Select>
    </Shell>
    </MuiFieldLookContext.Provider>,
  );
}

function MuiRadio(p: RadioRenderProps): Rendered {
  const css = useCss();
  const { fieldLook, cls, entryClass, lookContext } = useMuiFieldLook(p.look, { invalid: !!p.error });
  const Shell = useFieldShell();
  const ctl = useSelectController(p.field, p.options);
  const keys = optionKeys(ctl.options);
  const locked = ctl.state.disabled || ctl.state.readOnly;
  const entries = ctl.options.map((o) => ({
    o,
    selected: ctl.stringValue === String(o.value),
  }));
  return ctl.rendered(
    <MuiFieldLookContext.Provider value={lookContext}>
    <Shell
      widget="radio"
      id={p.id}
      label={p.label}
      hideLabel={p.hideLabel}
      labelAs="legend"
      surface="custom"
      required={p.required}
      disabled={ctl.state.disabled}
      helpText={p.helpText}
      helpPlacement={p.helpPlacement}
      errorPlacement={p.errorPlacement}
      helpLabel={p.helpLabel}
      error={p.error}
      style={p.shellStyle}
    >
      <RadioGroup
        name={p.id}
        aria-labelledby={p.label != null ? fieldLabelId(p.id) : undefined}
        aria-describedby={describedBy(p)}
        aria-invalid={p.error ? true : undefined}
        aria-required={p.required || undefined}
        value={ctl.stringValue}
        onChange={(e) => ctl.setFromString(e.target.value)}
        onBlur={onFocusLeave(ctl.onBlur)}
        className={cls("control", "text")}
        style={css(p.style)}
        sx={mergeSx(fieldLook?.control, nestSx("& .MuiFormControlLabel-label", fieldLook?.text))}
      >
        {entries.map(({ o, selected }, i) => (
          <Box key={keys[i]} className={entryClass(selected, "rxf-radio-entry")}>
            <FormControlLabel
              value={String(o.value)}
              control={
                <Radio
                  slotProps={{ input: { ref: i === 0 ? ctl.elementRef : undefined } }}
                />
              }
              label={o.name}
              disabled={locked || o.disabled}
            />
            {p.children?.(o, selected)}
          </Box>
        ))}
      </RadioGroup>
    </Shell>
    </MuiFieldLookContext.Provider>,
  );
}

function MuiCheckList(p: CheckListRenderProps): Rendered {
  const css = useCss();
  const { fieldLook, cls, lookContext } = useMuiFieldLook(p.look, { invalid: !!p.error });
  const Shell = useFieldShell();
  const ctl = useMultiSelectController(p.field, p.options);
  const keys = optionKeys(ctl.options);
  const locked = ctl.state.disabled || ctl.state.readOnly;
  return ctl.rendered(
    <MuiFieldLookContext.Provider value={lookContext}>
    <Shell
      widget="checkList"
      id={p.id}
      label={p.label}
      hideLabel={p.hideLabel}
      labelAs="legend"
      surface="custom"
      required={p.required}
      describeRequired
      disabled={ctl.state.disabled}
      helpText={p.helpText}
      helpPlacement={p.helpPlacement}
      errorPlacement={p.errorPlacement}
      helpLabel={p.helpLabel}
      error={p.error}
      style={p.shellStyle}
    >
      <FormGroup
        role="group"
        aria-labelledby={p.label != null ? fieldLabelId(p.id) : undefined}
        aria-describedby={requiredDescribedBy(p)}
        onBlur={onFocusLeave(ctl.onBlur)}
        className={cls("control", "text")}
        style={css(p.style)}
        sx={mergeSx(fieldLook?.control, nestSx("& .MuiFormControlLabel-label", fieldLook?.text))}
      >
        {ctl.options.map((o, i) => (
          <FormControlLabel
            key={keys[i]}
            control={
              <Checkbox
                slotProps={{
                  input: {
                    ref: i === 0 ? ctl.elementRef : undefined,
                    "aria-invalid": p.error ? true : undefined,
                  },
                }}
                checked={ctl.isSelected(o)}
                onChange={(e) => ctl.setSelected(o, e.target.checked)}
              />
            }
            label={o.name}
            disabled={locked || o.disabled}
          />
        ))}
      </FormGroup>
    </Shell>
    </MuiFieldLookContext.Provider>,
  );
}

function MuiWizard(p: WizardRenderProps) {
  // `none`: the pages only — the host's own actions move the wizard.
  const nav = p.navigation === "builtin";
  const shown = p.items.filter((i) => !i.hidden);
  return (
    <div style={p.hidden ? { display: "none" } : undefined}>
      {/* The stepper counts the shown pages only. */}
      {nav && (
        <Stepper
          activeStep={shown.findIndex((i) => i.key === p.items[p.index]?.key)}
          sx={{ mb: 2 }}
        >
          {shown.map((i) => (
            <Step key={i.key}>
              <StepLabel error={i.invalid}>{i.title}</StepLabel>
            </Step>
          ))}
        </Stepper>
      )}
      {/* Every page rendered: an unreached one is `silent`, not absent. */}
      {p.items.map((i) => (
        <div
          key={i.key}
          className="rxf-wizard-page"
          data-inactive={i.active ? undefined : ""}
          // Off screen with no css at all: hiding never hangs on a class.
          hidden={!i.active || undefined}
        >
          {i.content}
        </div>
      ))}
      {nav && (
        <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
          <Action
            actionId={StandardActionIds.back}
            text="Back"
            look="secondary"
            disabled={!p.canBack}
            onClick={p.back}
          />
          <Action
            actionId={StandardActionIds.next}
            text="Next"
            look="primary"
            disabled={!p.canNext}
            onClick={p.next}
          />
        </Stack>
      )}
    </div>
  );
}

/**
 * MUI's Accordion: its summary is the toggle (a button with `aria-expanded`),
 * and a collapsed panel stays mounted, its Collapse hiding it — `silent`
 * needs that.
 */
function MuiDisclosure(p: DisclosureRenderProps) {
  const css = useCss();
  // A disclosure's look is a group's: the wrapper around it, the toggle row (its title), the content.
  const look = useGroupStyle(p.look);
  const groups = useMuiLooks().group;
  useLookLayers("disclosure", p.look, groups);
  // The html look's container and toggle row, for a name MUI's looks lack.
  const html = useHtmlLookFallback("disclosure", p.look, (n) => groups?.[n] !== undefined, {
    invalid: !!p.invalid,
  });
  return (
    <Accordion
      expanded={p.open}
      onChange={(_, v) => p.setOpen(v)}
      disableGutters
      className={html.className("shell")}
      style={css(p.style)}
      sx={mergeSx(cssSx(html.style("shell")), { ...look?.wrapper, ...(p.hidden ? { display: "none" } : {}) })}
      data-invalid={p.invalid ? "" : undefined}
      // MUI wraps the toggle in an h3 whatever the outline says; the outline
      // is the form's, so a heading is one the author puts in the title.
      slotProps={{ heading: { component: "div" } }}
    >
      <AccordionSummary
        aria-controls={p.id}
        id={`${p.id}-toggle`}
        className={html.className("control")}
        sx={mergeSx(cssSx(html.style("control")), look?.title)}
        // MUI's own chevron is in @mui/icons-material, not a dependency here.
        expandIcon={webIcon({ name: "chevron-down" })}
      >
        <Typography component="span" color={p.invalid ? "error" : undefined}>
          {p.title}
        </Typography>
      </AccordionSummary>
      <AccordionDetails id={p.id} sx={look?.body}>
        {p.content}
      </AccordionDetails>
    </Accordion>
  );
}

/** `keepMounted`: the closed dialog stays in the DOM, hidden — `silent` needs that. */
function MuiDialogImpl(p: DialogRenderProps) {
  if (p.inline)
    return (
      <Box sx={{ border: 1, borderColor: "divider", borderRadius: 1, p: 2 }}>
        {p.title && <Typography variant="h6">{p.title}</Typography>}
        {p.content}
      </Box>
    );
  return (
    <MuiDialog open={p.open} onClose={p.onClose} keepMounted fullWidth>
      {p.title && <DialogTitle>{p.title}</DialogTitle>}
      <DialogContent>{p.content}</DialogContent>
      {p.closeAction && (
        <DialogActions>
          <Action
            actionId={StandardActionIds.close}
            text="Close"
            look="secondary"
            onClick={p.onClose}
          />
        </DialogActions>
      )}
    </MuiDialog>
  );
}

/**
 * The MUI implementation: every registry slot drawn with `@mui/material`.
 * Pass it to `FormProvider`; its `root` mounts MUI's `CssBaseline`, and an app
 * supplies its own `ThemeProvider` around it as usual.
 *
 * Three things it has to do that nothing else would make it: carry the label
 * a second time, privately, so the outlined frame can cut its notch; reach the
 * control slot through a stable `inputComponent`, or every keystroke remounts
 * the input; and keep a closed dialog mounted (`keepMounted`), which `silent`
 * needs.
 *
 * @group Rendering
 */
export const muiRenderers: FormRenderers = {
  name: "MUI",
  textfield: MuiTextField,
  checkbox: MuiCheckbox,
  displayOnly: MuiDisplayOnly,
  select: MuiSelect,
  radio: MuiRadio,
  checkList: MuiCheckList,
  text: MuiText,
  html: MuiHtml,
  icon: MuiIcon,
  richText: MuiRichText,
  image: MuiImage,
  action: MuiAction,
  contents: MuiContents,
  inline: MuiInline,
  wizard: MuiWizard,
  dialog: MuiDialogImpl,
  disclosure: MuiDisclosure,
  tabs: MuiTabs,
  elements: ElementsList,
  feed: MuiFeed,
  visibility: DefaultVisibility,
  form: FormElement,
  fieldShell: MuiFieldShell,
  inputFrame: MuiInputFrame,
  root: ({ children }) => (
    <>
      <CssBaseline />
      {children}
    </>
  ),
};

/** The web feed, with MUI's spinner; its "Load more" is MUI's own button through the action slot. */
function MuiFeed(p: FeedRenderProps<unknown>) {
  return <FeedList {...p} spinner={<CircularProgress size={28} />} />;
}
