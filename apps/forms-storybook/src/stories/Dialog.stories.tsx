import type { Meta, StoryObj } from "@storybook/react-vite";
import { useControl, useReactive, type Rendered } from "@rx-controls/react";
import { Action, Dialog, TextField } from "@rx-controls/forms-react";
import { CheckForm, Values, type ScopeArgs } from "../support";

interface DialogArgs extends ScopeArgs {
  startOpen: boolean;
  /** Draw the implementation's own Close; off, the dialog's own buttons are the way out. */
  closeAction: boolean;
}

function DialogDemo(a: DialogArgs): Rendered {
  const { rendered, update } = useReactive();
  const open = useControl(a.startOpen);
  const data = useControl({ last: "" });
  const setOpen = (v: boolean) => update((wc) => wc.setValue(open, v));
  return rendered(
    <>
      <div className="flex flex-row gap-3 items-center">
        <Action
          actionId="openDetails"
          text="More details…"
          onClick={() => setOpen(true)}
        />
        <span>Last name is required, inside the dialog.</span>
      </div>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="More details"
        closeAction={a.closeAction}
      >
        <TextField
          field={data.fields.last}
          label="Last name"
          required
          helpText="Validated while the dialog is closed."
        />
        {!a.closeAction && (
          <div className="flex flex-row gap-3">
            <Action actionId="done" text="Done" look="primary" onClick={() => setOpen(false)} />
            <Action actionId="cancel" text="Cancel" look="secondary" onClick={() => setOpen(false)} />
          </div>
        )}
      </Dialog>
      <CheckForm />
      <Values control={data} />
    </>,
  );
}

const meta: Meta<DialogArgs> = {
  title: "Containers/Dialog",
  render: (a) => <DialogDemo {...a} />,
  args: { startOpen: false, closeAction: true },
};
export default meta;
type Story = StoryObj<DialogArgs>;

/** Closed is `silent`: the content stays mounted and keeps validating. */
export const Closed: Story = {};

/**
 * Its own buttons, Done and Cancel, as the way out: `closeAction={false}` leaves the
 * implementation's Close off. Escape and the backdrop still dismiss it.
 */
export const OwnButtons: Story = { args: { closeAction: false } };

/** Design mode draws it inline, with no dialog chrome. */
export const DesignMode: Story = { args: { designMode: true } };
