import { useEffect } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  useControl,
  useReactive,
  useValidator,
  type Control,
  type Rendered,
} from "@rx-controls/react";
import {
  Contents,
  CheckboxField,
  CheckListField,
  DisplayOnlyField,
  FieldDefaults,
  RadioField,
  type ErrorToneRule,
  SelectField,
  TextField,
} from "@rx-controls/forms-react";
import { CheckForm, Values, type ScopeArgs } from "../support";

interface FieldArgs extends ScopeArgs {
  label: string;
  required: boolean;
  placeholder: string;
  helpText: string;
  multiline: boolean;
  rows: number;
  fieldDisabled: boolean;
  fieldReadOnly: boolean;
}

function Basic(a: FieldArgs): Rendered {
  const { rendered } = useReactive();
  const name = useControl("");
  return rendered(
    <>
      <TextField
        field={name}
        label={a.label}
        required={a.required}
        placeholder={a.placeholder}
        helpText={a.helpText}
        multiline={a.multiline}
        rows={a.rows}
        disabled={a.fieldDisabled}
        readOnly={a.fieldReadOnly}
      />
      <CheckForm />
      <Values control={name} />
    </>,
  );
}

const meta: Meta<FieldArgs> = {
  title: "Boundaries/Field",
  render: (a) => <Basic {...a} />,
  args: {
    label: "First name",
    required: false,
    placeholder: "Ada",
    helpText: "",
    multiline: false,
    rows: 3,
    fieldDisabled: false,
    fieldReadOnly: false,
  },
  argTypes: {
    fieldDisabled: { name: "disabled (field)" },
    fieldReadOnly: { name: "readOnly (field)" },
  },
};
export default meta;
type Story = StoryObj<FieldArgs>;

export const Plain: Story = {};

export const Required: Story = {
  args: { required: true, helpText: "Check the form to see the error." },
};

export const Multiline: Story = {
  args: { label: "Notes", multiline: true, placeholder: "" },
};

/** `rows` sets a multi-line field's height in lines; 3 when unset. */
export const MultilineRows: Story = {
  args: { label: "Notes", multiline: true, rows: 8, placeholder: "" },
};

/** A field-level lock cannot undo a region's, only add to it. */
export const Locked: Story = {
  args: { fieldReadOnly: true, helpText: "Read-only on the field itself." },
};

function Validators(): Rendered {
  const { rendered } = useReactive();
  const email = useControl("");
  return rendered(
    <>
      <TextField
        field={email}
        label="Email"
        inputType="email"
        inputMode="email"
        autoComplete="email"
        startIcon="@"
        endIcon={(rc) => ((rc.getValue(email) ?? "").includes("@") ? "✓" : null)}
        helpText="Two keyed rules, each published and cleared on its own."
        validate={{
          shape: (v) =>
            !v || v.includes("@") ? null : "That does not look like an email",
          length: (v) => (!v || v.length < 30 ? null : "Too long"),
        }}
      />
      <Values control={email} />
    </>,
  );
}

/** Keyed validators, icons inside the frame, and input hints. */
export const WithValidators: Story = { render: () => <Validators /> };

function Async(): Rendered {
  const { rendered } = useReactive();
  const name = useControl("");
  return rendered(
    <>
      <TextField
        field={name}
        label="Username"
        required
        helpText="An 800 ms availability check — try smith. Check the form while it runs: it waits."
        validate={{
          taken: async (v) => {
            await new Promise((r) => setTimeout(r, 800));
            return v?.trim().toLowerCase() === "smith" ? "Smith is taken" : null;
          },
        }}
      />
      <CheckForm />
      <Values control={name} />
    </>,
  );
}

/** An asynchronous rule: pending while it runs, superseded by the next keystroke. */
export const AsyncValidator: Story = { render: () => <Async /> };

function DefaultCycle(): Rendered {
  const { rendered } = useReactive();
  const data = useControl({ hasVet: true, vet: undefined as string | undefined });
  const f = data.fields;
  return rendered(
    <div className="flex flex-col gap-2">
      <CheckboxField field={f.hasVet} label="Has a vet" />
      <Contents hidden={(rc) => !rc.getValue(f.hasVet)}>
        <TextField
          field={f.vet}
          label="Vet's name"
          required
          defaultValue="Dr. Dolittle"
          helpText="Turn on clearHidden, untick above, tick again: cleared, then defaulted."
        />
      </Contents>
      <Values control={data} />
    </div>,
  );
}

/** `clearHidden` and `defaultValue` as a cycle: hide → cleared → show → defaulted. */
export const DefaultValueCycle: Story = {
  render: () => <DefaultCycle />,
  args: { clearHidden: true },
};

function Counted(): Rendered {
  const { rendered } = useReactive();
  const data = useControl({ reason: "", note: "" });
  return rendered(
    <Contents>
      <TextField
        field={data.fields.reason}
        label="Reason for access"
        multiline
        maxLength={300}
        showCount={{ format: (n, max) => `${n} / ${max} characters` }}
        helpText="Tell us what you need it for."
      />
      <TextField field={data.fields.note} label="Note" maxLength={20} showCount />
    </Contents>,
  );
}

/**
 * `showCount`: the count is part of the field, drawn in its shell and in the
 * input's description; `{ format }` for words of the field's own.
 */
export const CharacterCount: Story = { render: () => <Counted /> };

function Identifiers(): Rendered {
  const { rendered } = useReactive();
  const data = useControl({
    byEmail: false,
    email: "",
    byPhone: false,
    phone: "",
  });
  const f = data.fields;
  return rendered(
    <>
      {/* Only this group clears what it hides: the switch is the field's
          words, so each input is named by a label it does not draw. */}
      <Contents clearHidden>
        <CheckboxField field={f.byEmail} label="Identify me by email" />
        <TextField
          field={f.email}
          label="Email"
          hideLabel
          required
          hidden={(rc) => !rc.getValue(f.byEmail)}
        />
        <CheckboxField field={f.byPhone} label="Identify me by phone" />
        <TextField
          field={f.phone}
          label="Phone"
          hideLabel
          required
          hidden={(rc) => !rc.getValue(f.byPhone)}
        />
      </Contents>
      <CheckForm />
      <Values control={data} />
    </>,
  );
}

/**
 * `hideLabel`: each revealed input is named "Email" / "Phone" for assistive
 * technology, with nothing drawn; and a group's `clearHidden` clears an
 * identifier switched off, whatever the form says.
 */
export const HiddenLabel: Story = { render: () => <Identifiers /> };

function HelpAtLabelEnd(): Rendered {
  const { rendered } = useReactive();
  const data = useControl({ uvi: "", owner: "" });
  return rendered(
    <Contents>
      <TextField
        field={data.fields.uvi}
        label="Unique Vessel Identifier"
        helpText="A Unique Vessel Identifier is issued by AMSA."
        helpPlacement="labelEnd"
        required
      />
      <TextField
        field={data.fields.owner}
        label="Registered owner"
        helpText="As it appears on the registration."
      />
    </Contents>,
  );
}

/**
 * `helpPlacement="labelEnd"`: the help behind a button at the label's end,
 * against the default below. Either way it is the input's description.
 */
export const HelpPlacement: Story = { render: () => <HelpAtLabelEnd /> };

function CheckboxSides() {
  const { rendered } = useReactive();
  const data = useControl({ agree: false, commercial: false });
  return rendered(
    <Contents>
      <CheckboxField
        field={data.fields.agree}
        label="I agree to the terms"
        helpText="You can read them on the website."
        helpPlacement="labelEnd"
      />
      <CheckboxField
        field={data.fields.commercial}
        label="Commercial vessel"
        helpText="Used for hire or reward."
        helpPlacement="labelEnd"
        labelPosition="before"
      />
    </Contents>,
  );
}

/**
 * A checkbox's `labelPosition`: `after` (the default) — box, words, help —
 * or `before` — words, help, then the control at the row's end. Either way
 * the order drawn is the order focus takes.
 */
export const CheckboxLabelSide: Story = { render: () => <CheckboxSides /> };

function Beside() {
  const { rendered } = useReactive();
  const data = useControl({
    name: "",
    vessel: undefined as string | undefined,
    registration: "QLD 4321",
    agree: false,
    hull: undefined as string | undefined,
    gear: [] as string[],
    notes: "",
  });
  const f = data.fields;
  const options = [
    { name: "Fibreglass", value: "fibreglass" },
    { name: "Aluminium", value: "aluminium" },
  ];
  return rendered(
    <FieldDefaults orientation="horizontal">
      <Contents>
        <TextField field={f.name} label="Owner" helpText="As on the licence." />
        <SelectField
          field={f.vessel}
          label="Vessel type"
          options={[
            { name: "Runabout", value: "runabout" },
            { name: "Yacht", value: "yacht" },
          ]}
        />
        <DisplayOnlyField field={f.registration} label="Registration" />
        <CheckboxField field={f.agree} label="I agree to the terms" />
        <RadioField field={f.hull} label="Hull" options={options} />
        <CheckListField
          field={f.gear}
          label="Safety gear"
          options={[
            { name: "Life jackets", value: "lifejackets" },
            { name: "EPIRB", value: "epirb" },
          ]}
        />
        <TextField
          field={f.notes}
          label="Notes"
          multiline
          orientation="vertical"
          helpText="This field sets its own orientation."
        />
      </Contents>
    </FieldDefaults>,
  );
}

/**
 * `FieldDefaults orientation="horizontal"`: every field below that can take
 * a label beside its control does — a text field, a select, a display-only
 * value. A checkbox keeps its label after it, and a radio group and a check
 * list keep theirs above their column of options. A field's own
 * `orientation` wins (Notes).
 */
export const LabelsBeside: Story = { render: () => <Beside /> };

const positive = (v: string) =>
  v.trim() === "" ? "Enter a value" : Number(v) > 0 ? undefined : "Must be more than 0";

/** A table of numeric fields, one row per segment, every cell a field with its label hidden. */
function SegmentTable({ title }: { title: string }) {
  const { rendered, update } = useReactive();
  const rows = useControl([
    { span: "120", sag: "-2", tension: "" },
    { span: "abc", sag: "3.5", tension: "18" },
  ]);
  // Touched from the start, so the errors show without leaving each cell.
  useEffect(() => update((wc) => wc.setTouched(rows, true)), [rows, update]);
  const columns = [
    ["span", "Span (m)"],
    ["sag", "Sag (m)"],
    ["tension", "Tension (kN)"],
  ] as const;
  const grid = {
    display: "grid",
    gridTemplateColumns: "6rem repeat(3, 9rem)",
    gap: 8,
    alignItems: "start",
  } as const;
  return rendered(
    <div style={{ marginBottom: 24 }}>
      <strong>{title}</strong>
      <div style={{ ...grid, fontSize: 13, fontWeight: 600, marginTop: 8 }}>
        <span>Segment</span>
        {columns.map(([, label]) => (
          <span key={label}>{label}</span>
        ))}
      </div>
      {rows.elementsNow.map((row, i) => (
        <div key={i} style={{ ...grid, marginTop: 8 }}>
          <span style={{ paddingTop: 6 }}>{i + 1}</span>
          {columns.map(([key, label]) => (
            <TextField
              key={key}
              field={row.fields[key]}
              label={`${label}, segment ${i + 1}`}
              hideLabel
              inputMode="decimal"
              validate={positive}
            />
          ))}
        </div>
      ))}
    </div>,
  );
}

function ErrorTooltips() {
  return (
    <>
      <FieldDefaults errorPlacement="tooltip">
        <SegmentTable title='errorPlacement="tooltip" — the rows keep their height' />
      </FieldDefaults>
      <SegmentTable title="Default — each error below its cell" />
    </>
  );
}

/**
 * `FieldDefaults errorPlacement="tooltip"`: a table of numeric fields whose
 * errors show in a tooltip on the cell while it is hovered or focused, so
 * every row keeps one height — the invalid frame stays, and each input is
 * still described by its error. Below it, the same table with the default
 * placement.
 */
export const ErrorTooltipsInATable: Story = { render: () => <ErrorTooltips /> };

/**
 * The app's rule, defined once: a warning when every error on the control is
 * under its `warning` key — the library knows nothing of keys.
 */
const warningKey: ErrorToneRule = (c, rc) => {
  const keys = Object.keys(rc.getErrors(c));
  return keys.length > 0 && keys.every((k) => k === "warning") ? "warning" : undefined;
};

type Location = { length: string; distance: string };

/** One location: its own rule is red; the rule across its fields, set by the host under `warning`, yellow. */
function LocationRow({ row, n, grid }: { row: Control<Location>; n: number; grid: object }) {
  const { rendered } = useReactive();
  const { length, distance } = row.fields;
  // As a host publishes a server rule: `wc.setError(control, "warning", message)`.
  useValidator(
    distance,
    (d, rc) =>
      Number(d) > Number(rc.getValue(length))
        ? `Distance is past the segment's length (${rc.getValue(length) || 0} m)`
        : null,
    "warning",
  );
  return rendered(
    <div style={{ ...grid, marginTop: 8 }}>
      <span style={{ paddingTop: 6 }}>{n}</span>
      <TextField field={length} label={`Segment length, location ${n}`} hideLabel inputMode="decimal" validate={positive} />
      <TextField field={distance} label={`Distance, location ${n}`} hideLabel inputMode="decimal" validate={positive} />
    </div>,
  );
}

function LocationTable({ title }: { title: string }) {
  const { rendered, update } = useReactive();
  const rows = useControl<Location[]>([
    { length: "120", distance: "80" },
    { length: "120", distance: "150" },
    { length: "90", distance: "-5" },
    { length: "", distance: "40" },
  ]);
  useEffect(() => update((wc) => wc.setTouched(rows, true)), [rows, update]);
  const grid = { display: "grid", gridTemplateColumns: "6rem repeat(2, 14rem)", gap: 8, alignItems: "start" } as const;
  return rendered(
    <div style={{ marginBottom: 24 }}>
      <strong>{title}</strong>
      <div style={{ ...grid, fontSize: 13, fontWeight: 600, marginTop: 8 }}>
        <span>Location</span>
        <span>Segment length (m)</span>
        <span>Distance (m)</span>
      </div>
      {rows.elementsNow.map((row, i) => (
        <LocationRow key={i} row={row} n={i + 1} grid={grid} />
      ))}
    </div>,
  );
}

function Toned() {
  const { rendered, update } = useReactive();
  const one = useControl("");
  const other = useControl("");
  useEffect(
    () => update((wc) => [one, other].forEach((c) => wc.setTouched(c, true))),
    [one, other, update],
  );
  return rendered(
    <>
      <FieldDefaults errorTone={warningKey}>
        <FieldDefaults errorPlacement="tooltip">
          <LocationTable title='errorPlacement="tooltip" — hover or focus a cell' />
        </FieldDefaults>
        <LocationTable title="Default placement — each message below its cell" />
      </FieldDefaults>
      <strong>A field's own errorTone, over any rule</strong>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 16rem)", gap: 16, marginTop: 8 }}>
        <TextField field={one} label="Always a warning" required errorTone="warning" />
        <TextField field={other} label="An error (nothing supplied)" required />
      </div>
    </>,
  );
}

/**
 * `errorTone`: a shown error as an error (red) or a warning (yellow), the
 * app's choice. A `FieldDefaults` rule decides for the tables — a warning
 * when every error on a cell is under the host's `warning` key (here, a
 * distance past its segment's length); a cell's own rule (a value above 0)
 * stays an error, and wins when both apply. A field's own `errorTone` wins
 * over the rule. Under Fluent the icon, message, border and tooltip follow
 * the tone; the other implementations draw it as an error for now.
 */
export const ErrorTones: Story = { render: () => <Toned /> };
