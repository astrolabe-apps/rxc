import type { Meta, StoryObj } from "@storybook/react-vite";
import { useControl, useReactive, type Rendered } from "@rx-controls/react";
import { Action, CheckboxField, Tabs, TextDisplay, TextField, type TabsProps } from "@rx-controls/forms-react";
import { CheckForm, Values, type ScopeArgs } from "../support";

function TabsDemo({ styled }: { styled?: boolean }): Rendered {
  const { rc, rendered, update } = useReactive();
  const data = useControl({ first: "", email: "", notes: "", hideNotes: false });
  // Where the active tab lives: read here, written by the buttons below.
  const tab = useControl<string | undefined>(undefined);
  const f = data.fields;
  const go = (key: string) => () => update((wc) => wc.setValue(tab, key));
  return rendered(
    <>
      <CheckboxField field={f.hideNotes} label="Hide the Notes tab" />
      <TextDisplay text={`Current tab: ${rc.getValue(tab) ?? "(none yet)"}`} />
      <Action actionId="toDetails" text="Show Details" onClick={go("details")} />
      <Action actionId="toNotes" text="Show Notes" onClick={go("notes")} />
      <Tabs
        tab={tab}
        defaultTab="contact"
        {...(styled ? styles : {})}
        validationKey="main"
        items={[
          {
            key: "details",
            title: "Details",
            children: <TextField field={f.first} label="First name" />,
          },
          {
            key: "contact",
            title: "Contact",
            children: (
              <TextField
                field={f.email}
                label="Email"
                required
                helpText="Required on an inactive tab: it still validates, and the tab is marked."
              />
            ),
          },
          {
            key: "notes",
            title: "Notes",
            // Off the strip, its panel mounted; the active tab hands over.
            hidden: (rc) => rc.getValue(f.hideNotes),
            children: <TextField field={f.notes} label="Notes" multiline />,
          },
        ]}
      />
      <CheckForm />
      <Values control={data} />
    </>,
  );
}

/** The tabs and the content panel styled apart. */
const styles: Partial<TabsProps> = {
  style: { borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 8 },
  tabStyle: { paddingHorizontal: 20, color: "#334155", fontWeight: "600" },
  panelStyle: { padding: 16, backgroundColor: "#f8fafc" },
};

const meta: Meta<ScopeArgs> = {
  title: "Containers/Tabs",
  render: () => <TabsDemo />,
};
export default meta;

/**
 * Inactive panels are `silent`: mounted, off screen, still validating. A
 * hidden tab leaves the strip and its panel is `hidden` — kept mounted, no
 * longer validating. It opens on `defaultTab` ("contact"), and the active tab
 * lives in a control read above the strip and written by the two buttons —
 * leaving a tab that way touches it, as a click does.
 */
export const Tabs_: StoryObj<ScopeArgs> = { name: "Tabs" };

/**
 * The tabs and the content panel styled separately: `style` on the container,
 * `tabStyle` on every tab button, `panelStyle` on every panel.
 */
export const Styled: StoryObj<ScopeArgs> = {
  name: "Styled tabs and panel",
  render: () => <TabsDemo styled />,
};
