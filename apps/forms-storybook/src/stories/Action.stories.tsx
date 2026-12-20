import type { Meta, StoryObj } from "@storybook/react-vite";
import { untrackedRead } from "@rx-controls/core";
import { useControl, useReactive, type Rendered } from "@rx-controls/react";
import {
  Action,
  ActionOverrideProvider,
  Form,
  StandardActionIds,
  TextDisplay,
  TextField,
  type ActionRenderProps,
  type ActionLook,
  type IconPlacement,
} from "@rx-controls/forms-react";
import type { ScopeArgs } from "../support";

interface ActionArgs extends ScopeArgs {
  text: string;
  look: ActionLook;
  iconPlacement: IconPlacement;
  withIcon: boolean;
  actionDisabled: boolean;
}

const meta: Meta<ActionArgs> = {
  title: "Boundaries/Action",
  args: {
    text: "Save",
    look: "primary",
    iconPlacement: "before",
    withIcon: false,
    actionDisabled: false,
  },
  argTypes: {
    look: { control: "inline-radio", options: ["primary", "secondary", "link"] },
    iconPlacement: {
      control: "inline-radio",
      options: ["before", "after", "replace"],
    },
    actionDisabled: { name: "disabled (action)" },
  },
  render: (a) => (
    <Action
      actionId="save"
      text={a.text}
      look={a.look}
      icon={a.withIcon ? <span aria-hidden>✔</span> : undefined}
      iconPlacement={a.iconPlacement}
      disabled={a.actionDisabled}
      onClick={() => {}}
    />
  ),
};
export default meta;
type Story = StoryObj<ActionArgs>;

export const Button: Story = {};

export const Styles: Story = {
  render: () => (
    <div className="flex flex-row gap-2">
      <Action actionId="a" text="Primary" look="primary" />
      <Action actionId="b" text="Secondary" look="secondary" />
      <Action actionId="c" text="Link" look="link" />
    </div>
  ),
};

export const IconOnly: Story = {
  args: { withIcon: true, iconPlacement: "replace", text: "Save (accessible name)" },
};

/**
 * One visible word on every row, each button named for its row:
 * `accessibleName` is what assistive technology announces.
 */
export const AccessibleName: Story = {
  render: () => (
    <div className="flex flex-col gap-2">
      {["GML up to 26m", "GML over 26m"].map((row) => (
        <div key={row} className="flex flex-row items-center gap-2">
          <span>{row}</span>
          <Action actionId="delete" text="Delete" accessibleName={`Delete ${row}`} />
        </div>
      ))}
    </div>
  ),
};

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function Busy(): Rendered {
  const { rendered } = useReactive();
  const name = useControl("");
  return rendered(
    <div className="flex flex-col gap-2">
      <TextField field={name} label="Locked while Save all runs" />
      <div className="flex flex-row gap-2">
        <Action
          actionId="save"
          text="Save (self)"
          look="primary"
          onClick={() => wait(1500)}
        />
        <Action
          actionId="saveAll"
          text="Save all (global)"
          disableType="global"
          onClick={() => wait(1500)}
        />
      </div>
    </div>,
  );
}

/** An async handler shows busy; `global` locks the whole form while it runs. */
export const AsyncBusy: Story = { render: () => <Busy /> };

function Fancy(p: ActionRenderProps) {
  return (
    <button
      type="button"
      onClick={p.onClick}
      disabled={p.disabled}
      aria-label={p.accessibleName}
      style={{ borderRadius: 999, padding: "4px 14px", border: "2px dashed" }}
    >
      ＋ {p.text}
    </button>
  );
}

/** A host restyles one id for a region — including buttons it never wrote. */
export const OverrideById: Story = {
  render: () => (
    <ActionOverrideProvider value={{ [StandardActionIds.add]: Fancy }}>
      <div className="flex flex-row gap-2">
        <Action actionId={StandardActionIds.add} text="Add" look="primary" />
        <Action actionId="other" text="Not overridden" />
      </div>
    </ActionOverrideProvider>
  ),
};

function Submitting(): Rendered {
  const { rendered, update } = useReactive();
  const data = useControl({ first: "", last: "", sent: "" });
  const f = data.fields;
  return rendered(
    <Form
      onSubmit={async () => {
        await new Promise((r) => setTimeout(r, 600));
        const r = untrackedRead;
        update((wc) => wc.setValue(f.sent, `Sent ${r.getValue(f.first)} ${r.getValue(f.last)}`));
      }}
    >
      <div className="flex flex-col gap-2">
        <TextField field={f.first} label="First name" required />
        <TextField field={f.last} label="Last name" required />
        <div className="flex flex-row gap-2">
          <Action actionId="save" text="Save" look="primary" submit />
        </div>
        <TextDisplay text={f.sent} />
      </div>
    </Form>
  );
}

/**
 * `<Form onSubmit>` with an `<Action submit>`: Enter in either field submits,
 * only once `check()` passes — refused, every field shows its error — and
 * Save is busy until the handler settles.
 */
export const Submit: Story = { render: () => <Submitting /> };
