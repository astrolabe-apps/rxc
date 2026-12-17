import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  ControlContextProvider,
  createControlContext,
  type ControlContext,
} from "@rx-controls/react";
import {
  Action,
  CheckboxField,
  CheckListField,
  Dialog,
  Form,
  DisplayOnlyField,
  FormProvider,
  RadioField,
  SelectField,
  Tabs,
  TextDisplay,
  TextField,
  Wizard,
  Section,
  type TabsProps,
} from "@rx-controls/forms-react";
import { HtmlThemeProvider } from "@rx-controls/forms-html";
import { AntdLooksProvider, antdRenderers } from "../src/index";

// React 19 warns unless this is set for `act()`.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

/**
 * What Ant gets wrong silently, beyond the shared suite: its chrome is runtime
 * theme tokens, with no class to put one in, so the frame styles the control
 * slot through `style`; its checkbox takes the label as a child, which a shell
 * cannot reach, so the trailing label is a sibling; its tabs and modal each
 * need telling to keep content mounted (`forceRender`, and
 * `destroyOnHidden={false}`); and Ant 6 renamed props the POC still passed —
 * which it reports only as a console warning.
 */
let ctx: ControlContext;
let root: Root;
let container: HTMLDivElement;
let logged: string[];
beforeEach(() => {
  logged = [];
  for (const level of ["error", "warn"] as const)
    vi.spyOn(console, level).mockImplementation((...a: unknown[]) => void logged.push(a.map(String).join(" ")));
  ctx = createControlContext();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  expect(logged).toEqual([]);
});
const mount = (ui: ReactNode) =>
  act(() =>
    root.render(
      <ControlContextProvider value={ctx}>
        <FormProvider renderers={antdRenderers}>
          <Form>{ui}</Form>
        </FormProvider>
      </ControlContextProvider>,
    ),
  );

/** Two tabs, the first holding a required field `a` left empty. */
const twoTabs = (extra: Partial<TabsProps> = {}) => (
  <Tabs
    {...extra}
    items={[
      { key: "one", title: "First", children: <TextField field={ctx.newControl("")} id="a" required /> },
      { key: "two", title: "Second", children: <p>Two</p> },
    ]}
  />
);
/** Ant's tab nodes (what a tab style lands on), their words, the panels and the bar. */
const tabsDrawn = () => {
  const tabs = [...container.querySelectorAll<HTMLElement>('[role="tab"]')];
  return {
    tabs,
    nodes: tabs.map((t) => t.closest<HTMLElement>(".ant-tabs-tab")!),
    words: tabs.map((t) => t.querySelector<HTMLElement>("span")!),
    panels: tabs.map((t) => document.getElementById(t.getAttribute("aria-controls")!)!),
    list: container.querySelector<HTMLElement>('[role="tablist"]')!,
  };
};
/** A colour as the DOM normalises it. */
const colour = (c: string) => {
  const e = document.createElement("i");
  e.style.color = c;
  return e.style.color;
};

describe("Ant: tabs", () => {
  it("draws a tabs look from Ant's looks on the root, bar, each tab by state, its words and the panes", () => {
    const looks = {
      tabs: {
        boxed: {
          container: { opacity: 0.31 },
          list: { opacity: 0.32 },
          tab: { opacity: 0.33, color: "#010203" },
          selected: { opacity: 0.34 },
          panel: { opacity: 0.35 },
        },
      },
    };
    mount(<AntdLooksProvider looks={looks}>{twoTabs({ look: "boxed" })}</AntdLooksProvider>);
    const { nodes, words, panels, list } = tabsDrawn();
    expect(container.querySelector<HTMLElement>(".ant-tabs")!.style.opacity).toBe("0.31");
    expect(list.closest<HTMLElement>('[style*="0.32"]')).not.toBeNull();
    expect(nodes.map((n) => n.style.opacity)).toEqual(["0.34", "0.33"]);
    // The words take the colour: Ant colours the button inside the node itself.
    expect(words.map((w) => w.style.color)).toEqual([colour("#010203"), colour("#010203")]);
    expect(panels.map((p) => p.style.opacity)).toEqual(["0.35", "0.35"]);
  });

  it("draws an html look's tab parts for a name Ant's looks lack, selected against notSelected", () => {
    const theme = {
      looks: {
        strip: {
          control: "h-c",
          list: "h-l",
          entry: "h-e",
          selected: "h-s",
          notSelected: "h-n",
          text: "h-t",
          panel: "h-p",
        },
      },
    };
    mount(<HtmlThemeProvider theme={theme}>{twoTabs({ look: "strip" })}</HtmlThemeProvider>);
    const { nodes, words, panels, list } = tabsDrawn();
    expect(container.querySelector(".ant-tabs.h-c")).not.toBeNull();
    expect(list.closest(".h-l")).not.toBeNull();
    expect(nodes.map((n) => ["h-e", "h-s", "h-n"].filter((c) => n.classList.contains(c)))).toEqual([
      ["h-e", "h-s"],
      ["h-e", "h-n"],
    ]);
    expect(words.every((w) => w.classList.contains("h-t"))).toBe(true);
    expect(panels.every((p) => p.classList.contains("h-p"))).toBe(true);
  });

  it("keeps an invalid tab in the error colour when tabStyle sets a colour", () => {
    mount(twoTabs({ tabStyle: { color: "#123456" } }));
    act(() => tabsDrawn().tabs[1]!.click());
    const { words } = tabsDrawn();
    expect(words[0]!.hasAttribute("data-invalid")).toBe(true);
    expect(words[0]!.style.color).toBe(colour("#ff4d4f"));
    expect(words[1]!.style.color).toBe(colour("#123456"));
  });
});

describe("Ant", () => {
  it("draws the frame's chrome from theme tokens through style", () => {
    mount(<TextField field={ctx.newControl("")} id="name" label="Name" />);
    const input = container.querySelector<HTMLInputElement>("#name")!;
    // The control slot carries the reset; the frame around it the border.
    expect(input.style.border).toMatch(/none/);
    const frame = input.parentElement!;
    expect([frame.style.borderWidth, frame.style.borderStyle]).toEqual(["1px", "solid"]);
    // Full width with a border and padding: it fits its container only as
    // border-box, which it cannot leave to Ant's optional reset.css.
    expect(frame.style.boxSizing).toBe("border-box");
  });

  it("gives a checkbox its label as a sibling, with the required marker", () => {
    mount(<CheckboxField field={ctx.newControl(false)} id="ok" label="Agree" required />);
    const label = container.querySelector("label[for=ok]")!;
    expect(label.textContent).toContain("Agree");
    expect(label.textContent).toContain("*");
    expect(label.contains(container.querySelector("#ok"))).toBe(false);
  });

  it("mounts every tab from the start, and a modal before it first opens and after it closes", () => {
    const open = ctx.newControl(false);
    mount(
      <>
        <Tabs
          items={[
            { key: "a", title: "A", children: <TextField field={ctx.newControl("")} id="ta" /> },
            { key: "b", title: "B", children: <TextField field={ctx.newControl("")} id="tb" /> },
          ]}
        />
        <Dialog open={open} title="Details">
          <TextField field={ctx.newControl("")} id="inside" />
        </Dialog>
      </>,
    );
    // forceRender: the inactive tab and the never-opened modal are mounted.
    expect(document.getElementById("tb")).not.toBeNull();
    const inside = document.getElementById("inside");
    expect(inside).not.toBeNull();
    act(() => ctx.update((wc) => wc.setValue(open, true)));
    act(() => ctx.update((wc) => wc.setValue(open, false)));
    // destroyOnHidden={false}: still the same node after closing.
    expect(document.getElementById("inside")).toBe(inside);
  });

  it("draws a named field look on a text field, a select, a radio group, a check list, a checkbox and a display-only field", () => {
    const options = [
      { name: "One", value: "1" },
      { name: "Two", value: "2" },
    ];
    act(() =>
      root.render(
        <ControlContextProvider value={ctx}>
          <FormProvider renderers={antdRenderers}>
            <AntdLooksProvider
              looks={{
                field: {
                  styled: {
                    shell: { marginBottom: 13 },
                    label: (t) => ({ fontStyle: "italic", letterSpacing: t.fontSize / 10 }),
                    control: { borderRadius: 11 },
                    text: { fontWeight: 700 },
                  },
                },
              }}
            >
              <Form>
                <TextField field={ctx.newControl("")} id="t" label="T" look="styled" />
                <SelectField field={ctx.newControl("1")} id="s" label="S" options={options} look="styled" />
                <RadioField field={ctx.newControl("1")} id="r" label="R" options={options} look="styled" />
                <CheckListField field={ctx.newControl<string[]>([])} id="l" label="L" options={options} look="styled" />
                <CheckboxField field={ctx.newControl(false)} id="c" label="C" look="styled" />
                <DisplayOnlyField field={ctx.newControl("shown")} id="d" label="D" look="styled" />
              </Form>
            </AntdLooksProvider>
          </FormProvider>
        </ControlContextProvider>,
      ),
    );
    const shells = [...document.querySelectorAll<HTMLElement>('[data-look="styled"]')].map(
      (e) => e.closest(".ant-form-item") as HTMLElement,
    );
    expect(shells).toHaveLength(6);
    for (const sh of shells) expect(sh.style.marginBottom).toBe("13px");
    // the label, the control and its text each land on their own element
    const labelled = [...document.querySelectorAll<HTMLElement>("[id$='-label'], [id*='label']")].filter(
      (e) => e.style.fontStyle === "italic",
    );
    expect(labelled.length).toBeGreaterThanOrEqual(6);
    const frame = document.getElementById("t")!.parentElement as HTMLElement;
    expect(frame.style.borderRadius).toBe("11px");
    expect(document.getElementById("t")!.style.fontWeight).toBe("700");
    expect((document.getElementById("d") as HTMLElement).style.fontWeight).toBe("700");
    expect((document.querySelector('[role="radiogroup"], .ant-radio-group') as HTMLElement).style.borderRadius).toBe("11px");
    expect((document.querySelector('[role="group"]') as HTMLElement).style.fontWeight).toBe("700");
    expect((document.getElementById("c")!.closest(".ant-checkbox-wrapper") as HTMLElement).style.borderRadius).toBe("11px");
  });

  it("hands a look's function parts the window's width, for a group, a field and a text, and follows a resize", () => {
    const width = window.innerWidth;
    const resize = (w: number) => {
      Object.defineProperty(window, "innerWidth", { value: w, configurable: true });
      act(() => void window.dispatchEvent(new Event("resize")));
    };
    resize(900);
    act(() =>
      root.render(
        <ControlContextProvider value={ctx}>
          <FormProvider renderers={antdRenderers}>
            <AntdLooksProvider
              looks={{
                group: { w: { body: (_t, st) => ({ display: "flex", flexDirection: st.width >= 600 ? "row" : "column" }) } },
                field: { w: { shell: (_t, st) => ({ marginBottom: st.width >= 600 ? 21 : 7 }) } },
                text: { w: { style: (_t, st) => ({ letterSpacing: st.width >= 600 ? 3 : 1 }) } },
              }}
            >
              <Form>
                <Section title="T" look="w">
                  <TextDisplay text="x" look="w" />
                </Section>
                <TextField field={ctx.newControl("")} id="t" label="N" look="w" />
              </Form>
            </AntdLooksProvider>
          </FormProvider>
        </ControlContextProvider>,
      ),
    );
    const body = () => document.querySelector('[role="heading"]')!.nextElementSibling as HTMLElement;
    const shell = () => document.getElementById("t")!.closest(".ant-form-item") as HTMLElement;
    const text = () => [...document.querySelectorAll<HTMLElement>("span")].find((e) => e.textContent === "x")!;
    expect([body().style.flexDirection, shell().style.marginBottom, text().style.letterSpacing]).toEqual(["row", "21px", "3px"]);
    resize(400);
    expect([body().style.flexDirection, shell().style.marginBottom, text().style.letterSpacing]).toEqual(["column", "7px", "1px"]);
    resize(width);
  });

  it("layers a list of looks, a later over an earlier, for a group, a field, a text and an action", () => {
    act(() =>
      root.render(
        <ControlContextProvider value={ctx}>
          <FormProvider renderers={antdRenderers}>
            <AntdLooksProvider
              looks={{
                group: { a: { body: { display: "flex", flexDirection: "row" } }, b: { body: { gap: "9px" } } },
                field: {
                  a: { shell: { marginBottom: 13 }, control: { borderRadius: 11 } },
                  b: { control: { borderRadius: 5 }, text: { fontStyle: "italic" } },
                },
                text: { a: { strong: true, style: { letterSpacing: "3px" } }, b: { style: { fontStyle: "italic" } } },
                action: { a: { shape: "round", style: { opacity: 0.4 } }, b: { style: { letterSpacing: "2px" } } },
              }}
            >
              <Form>
                <Section title="T" look={["a", "b"]}>
                  <TextDisplay text="x" look={["a", "b"]} />
                </Section>
                <TextField field={ctx.newControl("")} id="t" label="N" look={["a", "b"]} />
                <Action actionId="go" text="Go" look={["a", "b"]} />
              </Form>
            </AntdLooksProvider>
          </FormProvider>
        </ControlContextProvider>,
      ),
    );
    const body = document.querySelector('[role="heading"]')!.nextElementSibling as HTMLElement;
    expect([body.style.flexDirection, body.style.gap]).toEqual(["row", "9px"]);
    const input = document.getElementById("t")!;
    expect((input.closest(".ant-form-item") as HTMLElement).style.marginBottom).toBe("13px");
    expect((input.parentElement as HTMLElement).style.borderRadius).toBe("5px");
    expect(input.style.fontStyle).toBe("italic");
    const text = [...document.querySelectorAll<HTMLElement>("span")].find((e) => e.textContent === "x")!;
    expect([text.style.letterSpacing, text.style.fontStyle]).toEqual(["3px", "italic"]);
    const go = [...document.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent === "Go")!;
    expect([go.style.opacity, go.style.letterSpacing]).toEqual(["0.4", "2px"]);
  });

  it("colours a toned display from theme tokens, through Typography's own colour", () => {
    mount(<TextDisplay text="Bad" tone="error" />);
    const shell = document.querySelector<HTMLElement>('[data-tone="error"]')!;
    expect(shell.style.color).not.toBe("");
    // Ant's Typography sets a colour of its own; it must inherit the tone.
    expect(shell.querySelector<HTMLElement>(".ant-typography")!.style.color).toBe("inherit");
  });

  it("spaces every child of a group, a display after a field in error included", () => {
    const c = ctx.newControl<string | undefined>(undefined);
    mount(
      <Section title="S">
        <TextField field={c} id="f" label="F" required />
        <TextDisplay text="after" />
      </Section>,
    );
    act(() => ctx.update((wc) => wc.setTouched(c, true)));
    const heading = document.querySelector('[role="heading"]')!;
    const body = heading.nextElementSibling as HTMLElement;
    expect([body.style.display, body.style.flexDirection, body.style.gap]).toEqual([
      "flex",
      "column",
      "12px",
    ]);
    // No margin for an error to take over, so nothing pulls the display up.
    expect(document.querySelector(".ant-form-item-margin-offset")).toBeNull();
  });

  it("sets section titles in the library's heading type, sized for a form", () => {
    mount(
      <Section title="Outer">
        <Section title="Inner">x</Section>
      </Section>,
    );
    const heading = (t: string) =>
      [...document.querySelectorAll<HTMLElement>('[role="heading"]')].find(
        (h) => h.textContent === t,
      )!;
    expect([heading("Outer").getAttribute("aria-level"), heading("Outer").style.fontSize]).toEqual([
      "2",
      "20px",
    ]);
    expect([heading("Inner").getAttribute("aria-level"), heading("Inner").style.fontSize]).toEqual([
      "3",
      "16px",
    ]);
  });

  it("offers no clear on a required select that has a value", () => {
    const opts = [{ name: "A", value: "a" }];
    mount(
      <>
        <SelectField field={ctx.newControl<string | undefined>("a")} id="req" options={opts} required />
        <SelectField field={ctx.newControl<string | undefined>("a")} id="opt" options={opts} />
      </>,
    );
    const clear = (id: string) =>
      document.getElementById(id)!.closest(".ant-select")!.querySelectorAll(".ant-select-clear").length;
    expect([clear("req"), clear("opt")]).toEqual([0, 1]);
  });

  it("passes no prop Ant 6 has deprecated", () => {
    const open = ctx.newControl(true);
    mount(
      <>
        <Action actionId="a" text="Before" icon={<span>i</span>} iconPlacement="before" />
        <Action actionId="b" text="After" icon={<span>i</span>} iconPlacement="after" />
        <Action actionId="c" text="Replace" icon={<span>i</span>} iconPlacement="replace" />
        <SelectField
          field={ctx.newControl<string | undefined>(undefined)}
          options={[{ name: "A", value: "a" }]}
        />
        <Wizard
          items={[
            { key: "1", title: "One", children: <p /> },
            { key: "2", title: "Two", children: <p /> },
          ]}
        />
        <Dialog open={open} title="Open">
          <p>open</p>
        </Dialog>
      </>,
    );
    // afterEach fails on any console output — Ant's deprecation warnings
    // arrive there, as `Warning: [antd: …] … is deprecated`.
    expect(document.body.textContent).toContain("open");
  });
});
