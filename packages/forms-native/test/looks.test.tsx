import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ControlContextProvider, createControlContext } from "@rx-controls/react";
import {
  Action,
  CheckboxField,
  CheckListField,
  Contents,
  DisplayOnlyField,
  Form,
  FormLooksProvider,
  FormProvider,
  NO_LOOK_STATE,
  RadioField,
  SelectField,
  Tabs,
  TextDisplay,
  TextField,
  type TabsProps,
} from "@rx-controls/forms-react";
import {
  NativeThemeProvider,
  nativeRenderers,
  resolvePart,
  type PartialNativeTheme,
} from "../src/index";

/**
 * Looks on React Native: a name resolved from the theme to plain styles —
 * no class. The suites see React Native's styles as
 * react-native-web writes them, inline.
 */
describe("looks (native)", () => {
  const ctx = createControlContext();
  let root: Root;
  let el: HTMLElement;
  let logged: string[];
  beforeEach(() => {
    logged = [];
    for (const l of ["error", "warn", "log"] as const)
      vi.spyOn(console, l).mockImplementation((...a) => void logged.push(a.map(String).join(" ")));
    el = document.createElement("div");
    document.body.appendChild(el);
    root = createRoot(el);
  });
  afterEach(() => {
    act(() => root.unmount());
    el.remove();
    vi.restoreAllMocks();
  });
  const theme: PartialNativeTheme = {
    tokens: { colors: { accent: "#ff0000", danger: "#00f" } },
    looks: {
      card: {
        shell: { padding: 8, backgroundColor: "$accent/50" },
        control: { borderWidth: 1, color: "$accent", gap: 4 },
        text: { fontSize: 18 },
        labelText: { fontSize: 20, fontWeight: "bold" },
      },
      bare: { control: { replace: { padding: 2 } } },
    },
  };
  const mount = (ui: ReactNode, t: PartialNativeTheme = theme) =>
    act(() =>
      root.render(
        <ControlContextProvider value={ctx}>
          <FormProvider renderers={nativeRenderers}>
            <NativeThemeProvider theme={t}>
              <Form>{ui}</Form>
            </NativeThemeProvider>
          </FormProvider>
        </ControlContextProvider>,
      ),
    );
  const style = (e: Element | null) => (e as HTMLElement).style;
  /** The innermost element whose text is exactly `t`: the words, not the wrapper around them. */
  const words = (t: string) =>
    [...el.querySelectorAll("div")].filter((d) => d.textContent === t).pop()!;

  it("styles each part of a field: shell, frame, label and the input's own text", () => {
    mount(<TextField field={ctx.newControl("")} id="t" label="Name" look="card" />);
    const input = document.getElementById("t")!;
    const frame = input.parentElement!;
    const shell = frame.parentElement!;
    const label = document.getElementById("t-label")!;
    expect(style(shell).padding).toBe("8px");
    // a token with a tint: red at 50%
    expect(style(shell).backgroundColor).toMatch(/rgba\(255, 0, 0, 0\.5/);
    expect(style(frame).borderWidth).toBe("1px");
    expect(style(frame).gap).toBe("4px");
    expect(style(label).fontSize).toBe("20px");
    expect(style(label).fontWeight).toBe("bold");
    // a text property in `control` follows the words, not the frame
    expect(style(input).color).toMatch(/rgba\(255, 0, 0, 1/);
    expect(style(frame).color).toBe("");
    expect(style(input).fontSize).toBe("18px");
    expect(logged).toEqual([]);
  });

  it("styles a select, a radio group, a check list, a checkbox and a display-only field: shell, control and text", () => {
    const options = [
      { name: "One", value: "1" },
      { name: "Two", value: "2" },
    ];
    mount(
      <>
        <SelectField field={ctx.newControl("1")} id="s" label="S" options={options} look="fl" />
        <RadioField field={ctx.newControl("1")} id="r" label="R" options={options} look="fl" />
        <CheckListField field={ctx.newControl<string[]>([])} id="l" label="L" options={options} look="fl" />
        <CheckboxField field={ctx.newControl(false)} id="c" label="C" look="fl" />
        <DisplayOnlyField field={ctx.newControl("shown")} id="d" label="D" look="fl" shellStyle={{ opacity: 0.5 }} />
      </>,
      {
        ...theme,
        looks: {
          ...theme.looks,
          fl: {
            shell: { marginBottom: 13 },
            control: { borderRadius: 11 },
            text: { fontStyle: "italic" },
          },
        },
      },
    );
    // shell: every widget's wrapper takes the look's shell (and the author's `shellStyle`)
    const withShell = [...el.querySelectorAll<HTMLElement>("div")].filter((d) => d.style.marginBottom === "13px");
    expect(withShell).toHaveLength(5);
    expect(withShell.some((d) => d.style.opacity === "0.5")).toBe(true);
    // control on each widget's own element, text on its words
    expect(style(el.querySelector('[role="radiogroup"]')).borderRadius).toBe("11px");
    expect(style(el.querySelector('[role="radiogroup"] [role="radio"] + div, [role="radiogroup"] [role="radio"] div:last-child, [role="radiogroup"] [role="radio"]'))).toBeTruthy();
    const italic = [...el.querySelectorAll<HTMLElement>("div")].filter((d) => d.style.fontStyle === "italic");
    expect(italic.length).toBeGreaterThanOrEqual(5);
    expect(style(el.querySelector('[role="group"]')).borderRadius).toBe("11px");
    expect(style(el.querySelector('[role="checkbox"][id="c"]')).borderRadius).toBe("11px");
    expect(style(words("shown")).fontStyle).toBe("italic");
    expect(style(document.getElementById("d")).borderRadius).toBe("11px");
    expect(logged).toEqual([]);
  });

  it("styles a group's wrapper, title and body, and keeps hiding", () => {
    mount(
      <>
        <Contents look="card" title="Hi" id="g">
          x
        </Contents>
        <Contents look="card" hidden>
          y
        </Contents>
      </>,
    );
    const title = el.querySelector("h2")!;
    const wrapper = title.parentElement!;
    expect(style(wrapper).padding).toBe("8px");
    expect(style(title).fontSize).toBe("20px");
    expect(style(title.nextElementSibling).borderWidth).toBe("1px");
    // body text reaches the words inside it
    expect(style(title.nextElementSibling!.firstElementChild).color).toMatch(/255, 0, 0/);
    const hidden = [...el.children].find((c) => c.textContent === "y") as HTMLElement;
    expect(hidden.style.display).toBe("none");
    expect(hidden.style.padding).toBe("8px");
  });

  it("styles an action and a text display", () => {
    mount(
      <>
        <Action actionId="go" text="Go" look="card" onClick={() => {}} />
        <TextDisplay text="hello" look="card" />
      </>,
    );
    const button = el.querySelector("button")!;
    expect(style(button.parentElement).padding).toBe("8px");
    expect(style(button).borderWidth).toBe("1px");
    expect(style(button.firstElementChild).color).toMatch(/255, 0, 0/);
    const text = words("hello");
    expect(style(text).fontSize).toBe("18px");
  });

  it("lets a look's padding shorthand win over the base button's per-axis padding, as later wins in CSS", () => {
    mount(
      <>
        <Action actionId="flush" text="Flush" look="flush" onClick={() => {}} />
        <Action actionId="sides" text="Sides" look="sides" onClick={() => {}} />
      </>,
      {
        ...theme,
        looks: {
          flush: { control: { padding: 0 } },
          // A shorthand and a more specific value in the same piece: the specific one stays.
          sides: { control: { padding: 20, paddingHorizontal: 4 } },
        },
      },
    );
    const [flush, sides] = [...el.querySelectorAll<HTMLElement>("button")];
    expect([flush!.style.paddingLeft, flush!.style.paddingTop]).toEqual(["0px", "0px"]);
    expect([sides!.style.paddingLeft, sides!.style.paddingTop]).toEqual(["4px", "20px"]);
  });

  it("lets a text display shrink in a row, wrapper and words, unless a look says otherwise", () => {
    mount(
      <>
        <TextDisplay text="A long panel title" />
        <TextDisplay text="fixed" shellStyle={{ flexShrink: 0 }} style={{ flexShrink: 0 }} />
      </>,
    );
    const text = words("A long panel title");
    expect([style(text).flexShrink, style(text.parentElement).flexShrink]).toEqual(["1", "1"]);
    const fixed = words("fixed");
    expect([style(fixed).flexShrink, style(fixed.parentElement).flexShrink]).toEqual(["0", "0"]);
  });

  it("applies the author's style after the look, and shellStyle to the wrapper", () => {
    mount(
      <TextDisplay
        text="hello"
        look="card"
        style={{ fontSize: 30, fontWeight: "bold" }}
        shellStyle={{ padding: 1 }}
      />,
    );
    const text = words("hello");
    expect(style(text).fontSize).toBe("30px"); // the author's style wins over every part
    expect(style(text).fontWeight).toBe("bold");
    expect(style(text.parentElement).padding).toBe("1px");

    mount(<Action actionId="go" text="Go" look="card" style={{ borderWidth: 3 }} onClick={() => {}} />);
    expect(style(el.querySelector("button")).borderWidth).toBe("3px");
  });

  it("follows a derived look, and draws the base look for an unknown name once", () => {
    const which = ctx.newControl("card");
    mount(
      <TextDisplay text="hello" look={(rc) => rc.getValue(which)} />,
    );
    const text = () => words("hello");
    expect(style(text()).fontSize).toBe("18px");
    act(() => ctx.update((wc) => wc.setValue(which, "nope")));
    // the base look: the theme's own 16px, not the card's 18px
    expect(style(text()).fontSize).toBe("16px");
    act(() => ctx.update((wc) => wc.setValue(which, "nope2")));
    act(() => ctx.update((wc) => wc.setValue(which, "nope")));
    expect(logged.filter((l) => l.includes('look "nope"'))).toHaveLength(1);
    expect(logged.filter((l) => l.includes('look "nope2"'))).toHaveLength(1);
    logged.length = 0;
  });

  it("replaces the theme's own styling of an element only when asked", () => {
    mount(
      <>
        <Action actionId="a" text="A" look="bare" onClick={() => {}} />
        <Action actionId="b" text="B" onClick={() => {}} />
      </>,
    );
    const [a, b] = [...el.querySelectorAll("button")];
    // the base button's own 6px corners are the theme's, and the look replaced them
    expect(style(a).borderRadius).toBe("");
    expect(style(b).borderRadius).toBe("6px");
    expect(style(a).padding).toBe("2px");
  });

  it("puts a radio look's entry on every option and selected / notSelected on its two states", () => {
    const options = [
      { name: "One", value: "1" },
      { name: "Two", value: "2" },
    ];
    mount(<RadioField field={ctx.newControl("1")} id="r" label="Pick" options={options} look="opts" />, {
      looks: {
        opts: {
          entry: { padding: 5 },
          selected: { backgroundColor: "#00ff00" },
          notSelected: { backgroundColor: "#ff0000" },
        },
      },
    });
    const entry = (name: string) => words(name).closest('[role="radio"]')!.parentElement!;
    const look = (name: string) => [style(entry(name)).padding, style(entry(name)).backgroundColor];
    expect(look("One")).toEqual(["5px", expect.stringMatching(/0, 255, 0/)]);
    expect(look("Two")).toEqual(["5px", expect.stringMatching(/255, 0, 0/)]);
    // the theme's own entry gap sits beneath them
    expect(style(entry("One")).gap).toBe("4px");
  });

  it("lets a radio's replacing entry drop the theme's own entry style and keep its own", () => {
    mount(<RadioField field={ctx.newControl("1")} id="r" label="Pick" options={[{ name: "One", value: "1" }]} look="rep" />, {
      looks: { rep: { entry: { replace: { padding: 7 } } } },
    });
    const entry = words("One").closest('[role="radio"]')!.parentElement!;
    expect([style(entry).padding, style(entry).gap]).toEqual(["7px", ""]);
  });

  it("layers the theme's slot, the look and the author's style, the later winning", () => {
    mount(
      <Action
        actionId="a"
        text="A"
        look="card"
        style={{ paddingHorizontal: 1 }}
        onClick={() => {}}
      />,
      { looks: { card: { control: { paddingHorizontal: 9, paddingVertical: 9 } } } },
    );
    const b = style(el.querySelector("button"));
    // theme: 16 / 8; the look over it: 9 / 9; the author's over both: 1 horizontally
    expect([b.paddingLeft, b.paddingRight, b.paddingTop]).toEqual(["1px", "1px", "9px"]);
  });

  it("gives a look function the window's width, and follows it when the window resizes", async () => {
    // react-native-web debounces the window's resize
    const resize = (w: number) =>
      act(async () => {
        // what react-native-web measures the window by
        Object.defineProperty(document.documentElement, "clientWidth", { value: w, configurable: true });
        window.dispatchEvent(new Event("resize"));
        await new Promise((r) => setTimeout(r, 80));
      });
    mount(<TextDisplay text="hello" look="wide" />, {
      looks: { wide: { control: (s) => ({ fontSize: s.width >= 700 ? 22 : 11 }) } },
    });
    await resize(400);
    expect(style(words("hello")).fontSize).toBe("11px");
    await resize(900);
    expect(style(words("hello")).fontSize).toBe("22px");
  });

  const formLooks = { "form-only": { shell: "p-4" } };
  it("says once that a look of the form's own is class-valued and not drawn, and a name found nowhere is unknown", () => {
    mount(
      <FormLooksProvider looks={formLooks}>
        <TextDisplay text="a" look="form-only" />
        <TextDisplay text="b" look="form-only" />
        <TextDisplay text="c" look="nowhere-at-all" />
      </FormLooksProvider>,
    );
    expect(logged.filter((l) => l.includes('look "form-only"') && l.includes("not drawn on native"))).toHaveLength(1);
    expect(logged.filter((l) => l.includes('text look "nowhere-at-all"'))).toHaveLength(1);
    logged.length = 0;
  });

  it("reports a colour token the theme lacks once, and leaves the colour out", () => {
    mount(
      <TextDisplay text="hello" look="x" />,
      { looks: { x: { control: { color: "$missing", fontSize: 11 } } } },
    );
    const text = words("hello");
    expect(style(text).fontSize).toBe("11px");
    // the base look's own colour, the token's left out
    expect(style(text).color).toMatch(/31, 41, 55/);
    expect(logged.filter((l) => l.includes('"$missing"'))).toHaveLength(1);
    logged.length = 0;
  });

  /** Two tabs, the first holding a required field `a` left empty. */
  const twoTabs = (extra: Partial<TabsProps> = {}) => (
    <Tabs
      {...extra}
      items={[
        { key: "one", title: "First", children: <TextField field={ctx.newControl("")} id="a" required /> },
        { key: "two", title: "Second", children: <TextDisplay text="Two" /> },
      ]}
    />
  );
  const tabsDrawn = () => {
    const tabs = [...el.querySelectorAll<HTMLElement>('[role="tab"]')];
    return {
      tabs,
      words: tabs.map((t) => words(t.textContent!.replace("●", ""))),
      panels: [...el.querySelectorAll<HTMLElement>('[role="tabpanel"]')],
      list: el.querySelector<HTMLElement>('[role="tablist"]')!,
    };
  };

  it("styles a tab strip's parts: container, list, each tab by state, its words and the panels", () => {
    mount(
      twoTabs({ look: "strip", style: { marginTop: 3 }, tabStyle: { paddingLeft: 9 }, panelStyle: { padding: 11 } }),
      {
        ...theme,
        looks: {
          strip: {
            control: { opacity: 0.31 },
            list: { opacity: 0.32 },
            entry: { opacity: 0.33 },
            selected: { borderBottomWidth: 4 },
            notSelected: { borderBottomWidth: 1 },
            text: { color: "#010203" },
            panel: { opacity: 0.35 },
          },
        },
      },
    );
    const { tabs, words: ws, panels, list } = tabsDrawn();
    const outer = list.parentElement!;
    expect([style(outer).opacity, style(outer).marginTop]).toEqual(["0.31", "3px"]);
    expect(style(list).opacity).toBe("0.32");
    expect(tabs.map((t) => [style(t).opacity, style(t).borderBottomWidth, style(t).paddingLeft])).toEqual([
      ["0.33", "4px", "9px"],
      ["0.33", "1px", "9px"],
    ]);
    // Text does not inherit on React Native: the words carry the colour.
    expect(ws.map((w) => style(w).color)).toEqual(["rgba(1, 2, 3, 1.00)", "rgba(1, 2, 3, 1.00)"]);
    expect(panels.map((p) => [style(p).opacity, style(p).padding])).toEqual([
      ["0.35", "11px"],
      ["0.35", "11px"],
    ]);
    // The inactive panel stays hidden over its style.
    expect(panels.map((p) => style(p).display)).toEqual(["", "none"]);
    expect(logged).toEqual([]);
  });

  it("routes tabStyle's text properties to the tab's words, and keeps an invalid tab's marker", () => {
    mount(twoTabs({ tabStyle: { color: "#123456", fontSize: 19 } }));
    act(() => tabsDrawn().tabs[1]!.click());
    const { tabs, words: ws } = tabsDrawn();
    expect([style(ws[1]!).color, style(ws[1]!).fontSize]).toEqual(["rgba(18, 52, 86, 1.00)", "19px"]);
    expect(style(tabs[1]!).color).toBe("");
    expect(tabs[0]!.textContent).toContain("●");
    expect(tabs[1]!.textContent).not.toContain("●");
    expect(logged).toEqual([]);
  });

});

describe("resolvePart", () => {
  const colors = { accent: "#abc" };
  it("evaluates a function of state, and lets the author's style win", () => {
    const look = {
      control: (s: typeof NO_LOOK_STATE) => ({
        backgroundColor: s.pressed ? "$accent" : "#fff",
        color: "#000",
        padding: 4,
      }),
    };
    const idle = resolvePart(look, "control", NO_LOOK_STATE, colors);
    expect(idle.box).toEqual({ backgroundColor: "#fff", padding: 4 });
    expect(idle.text).toEqual({ color: "#000" });
    const pressed = resolvePart(look, "control", { ...NO_LOOK_STATE, pressed: true }, colors, {
      padding: 0,
    });
    expect(pressed.box).toEqual({ backgroundColor: "#abc", padding: 0 });
  });

  it("puts everything on the words for an element that is only words", () => {
    const r = resolvePart({ text: { padding: 2, fontSize: 9 } }, "text", NO_LOOK_STATE, colors, undefined, true);
    expect(r.box).toBeUndefined();
    expect(r.text).toEqual({ padding: 2, fontSize: 9 });
  });

  it("says when a part replaces", () => {
    expect(resolvePart({ control: { replace: { padding: 1 } } }, "control", NO_LOOK_STATE, colors).replace).toBe(true);
    expect(resolvePart({ control: { padding: 1 } }, "control", NO_LOOK_STATE, colors).replace).toBe(false);
  });
});
