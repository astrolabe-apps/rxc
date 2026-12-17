import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { FluentProvider, webDarkTheme } from "@fluentui/react-components";
import {
  ControlContextProvider,
  createControlContext,
  type ControlContext,
} from "@rx-controls/react";
import {
  Action,
  CheckboxField,
  CheckListField,
  DisplayOnlyField,
  Dialog,
  Form,
  FormProvider,
  RadioField,
  Section,
  SelectField,
  Tabs,
  TextDisplay,
  TextField,
  fieldErrorId,
  fieldLabelId,
  fieldHelpId,
  FormLooksProvider,
  FieldDefaults,
  type TabsProps,
} from "@rx-controls/forms-react";
import { HtmlThemeProvider } from "@rx-controls/forms-html";
import { FluentLooksProvider, fluentRenderers } from "../src/index";

// React 19 warns unless this is set for `act()`.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

/**
 * What Fluent gets wrong silently, beyond the shared suite: its `Field` hands
 * its own ids and ARIA to the control through context, and its `RadioGroup`
 * copies the group's description onto every radio; a kept-mounted dialog is
 * hidden only by opacity and `aria-hidden`, so its controls still take focus;
 * a second themed `FluentProvider` would replace the host app's theme; and
 * `TabList` draws a strip with no panel wiring. Plus what makes it worth
 * having: the frame is Fluent's own `Input`, the control in its slot.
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
const form = (ui: ReactNode) => (
  <ControlContextProvider value={ctx}>
    <FormProvider renderers={fluentRenderers}>
      <Form>{ui}</Form>
    </FormProvider>
  </ControlContextProvider>
);
const mount = (ui: ReactNode) => act(() => root.render(form(ui)));
const set = <V,>(c: { value: V } | object, v: V) =>
  act(() => ctx.update((wc) => wc.setValue(c as never, v as never)));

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
/** Fluent's tabs, their words (the `content` slot), the panels and the list. */
const tabsDrawn = () => {
  const tabs = [...container.querySelectorAll<HTMLElement>('[role="tab"]')];
  return {
    tabs,
    words: tabs.map((t) => t.querySelector<HTMLElement>(".fui-Tab__content")!),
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

describe("Fluent: tabs", () => {
  it("draws a tabs look from Fluent's looks on the container, list, each tab by state, its words and the panels", () => {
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
    mount(<FluentLooksProvider looks={looks}>{twoTabs({ look: "boxed" })}</FluentLooksProvider>);
    const { tabs, words, panels, list } = tabsDrawn();
    expect(container.querySelector<HTMLElement>('[data-look="boxed"]')!.style.opacity).toBe("0.31");
    expect(list.style.opacity).toBe("0.32");
    expect(tabs.map((t) => t.style.opacity)).toEqual(["0.34", "0.33"]);
    // Fluent colours the words on the content slot, so the colour goes there.
    expect(words.map((w) => w.style.color)).toEqual([colour("#010203"), colour("#010203")]);
    expect(panels.map((p) => p.style.opacity)).toEqual(["0.35", "0.35"]);
  });

  it("draws an html look's tab parts for a name Fluent's looks lack, selected against notSelected", () => {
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
    const { tabs, words, panels, list } = tabsDrawn();
    expect(container.querySelector(".h-c")).not.toBeNull();
    expect(list.classList.contains("h-l")).toBe(true);
    expect(tabs.map((t) => ["h-e", "h-s", "h-n"].filter((c) => t.classList.contains(c)))).toEqual([
      ["h-e", "h-s"],
      ["h-e", "h-n"],
    ]);
    expect(words.every((w) => w.classList.contains("h-t"))).toBe(true);
    expect(panels.every((p) => p.classList.contains("h-p"))).toBe(true);
  });

  it("keeps an invalid tab in the danger colour, on its words, when tabStyle sets a colour", () => {
    mount(twoTabs({ tabStyle: { color: "#123456" } }));
    act(() => tabsDrawn().tabs[1]!.click());
    const { tabs, words } = tabsDrawn();
    expect(tabs[0]!.hasAttribute("data-invalid")).toBe(true);
    expect(words[0]!.style.color).toBe("var(--colorStatusDangerForeground1)");
    expect(words[1]!.style.color).toBe(colour("#123456"));
  });
});

describe("Fluent", () => {
  for (const orientation of ["horizontal", "vertical"] as const)
    it(`lays a labelEnd field's InfoLabel out as Field lays a plain label, ${orientation}`, () => {
      mount(
        <FieldDefaults orientation={orientation}>
          <TextField field={ctx.newControl("")} id="plain" label="Plain" helpText="Below" />
          <TextField field={ctx.newControl("")} id="end" label="End" helpText="Beside" helpPlacement="labelEnd" />
        </FieldDefaults>,
      );
      const plain = document.getElementById(fieldLabelId("plain"))!;
      const info = document.getElementById(fieldLabelId("end"))!.closest(".fui-InfoLabel") as HTMLElement;
      expect(info).not.toBeNull();
      // Field's label slot (its class and its orientation's styles) on the
      // InfoLabel's root, the element Field lays beside or above the control.
      const css = (e: Element) => getComputedStyle(e);
      for (const e of [plain, info]) expect(e.classList).toContain("fui-Field__label");
      for (const k of ["paddingTop", "paddingBottom", "marginRight", "marginBottom", "gridRowStart", "gridColumnStart"] as const)
        expect([k, css(info)[k]]).toEqual([k, css(plain)[k]]);
      // Not vacuous: Field's orientation styles do resolve here.
      if (orientation === "horizontal") expect(css(info).marginRight).not.toBe("");
      else expect(css(info).marginBottom).not.toBe("");
    });

  it("keeps a look's label style beside Field's classes on a labelEnd field's InfoLabel", () => {
    act(() =>
      root.render(
        <ControlContextProvider value={ctx}>
          <FormProvider renderers={fluentRenderers}>
            <FluentLooksProvider looks={{ field: { styled: { label: { fontStyle: "italic" } } } }}>
              <Form>
                <FieldDefaults orientation="horizontal">
                  <TextField field={ctx.newControl("")} id="end" label="End" helpText="Beside" helpPlacement="labelEnd" look="styled" />
                </FieldDefaults>
              </Form>
            </FluentLooksProvider>
          </FormProvider>
        </ControlContextProvider>,
      ),
    );
    const info = document.getElementById(fieldLabelId("end"))!.closest(".fui-InfoLabel") as HTMLElement;
    expect(info.classList).toContain("fui-Field__label");
    expect(info.style.fontStyle).toBe("italic");
    });

  it("draws a named field look on a text field, a select, a radio group, a check list, a checkbox and a display-only field", () => {
    const options = [
      { name: "One", value: "1" },
      { name: "Two", value: "2" },
    ];
    act(() =>
      root.render(
        <ControlContextProvider value={ctx}>
          <FormProvider renderers={fluentRenderers}>
            <FluentLooksProvider
              looks={{
                action: { styled: { style: { opacity: 0.4 } } },
                field: {
                  styled: {
                    shell: { marginBottom: "13px" },
                    label: { fontStyle: "italic" },
                    control: { borderRadius: "11px" },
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
                <Action actionId="go" text="Go" look="styled" />
              </Form>
            </FluentLooksProvider>
          </FormProvider>
        </ControlContextProvider>,
      ),
    );
    const shells = [...document.querySelectorAll<HTMLElement>('[data-look="styled"]')];
    expect(shells.length).toBeGreaterThanOrEqual(6);
    expect(shells.filter((e) => e.style.marginBottom === "13px")).toHaveLength(6);
    const italic = [...document.querySelectorAll<HTMLElement>("label, div")].filter((e) => e.style.fontStyle === "italic");
    expect(italic.length).toBeGreaterThanOrEqual(6);
    // the control on the input's frame, the text on the input itself
    const input = document.getElementById("t")!;
    expect(input.closest(".fui-Input")!.getAttribute("style")).toContain("border-radius: 11px");
    expect(input.style.fontWeight).toBe("700");
    expect(document.getElementById("s")!.style.fontWeight === "700" || document.getElementById("s")!.getAttribute("style")?.includes("11px")).toBe(true);
    expect((document.querySelector('[role="radiogroup"]') as HTMLElement).style.borderRadius).toBe("11px");
    expect((document.querySelector('[role="group"]') as HTMLElement).style.fontWeight).toBe("700");
    expect((document.getElementById("d") as HTMLElement).style.fontWeight).toBe("700");
    // an action look's `style` survives the button's own
    expect(([...document.querySelectorAll("button")].find((b) => b.textContent === "Go") as HTMLElement).style.opacity).toBe("0.4");
    expect((document.getElementById("c")!.closest(".fui-Checkbox") as HTMLElement).style.borderRadius).toBe("11px");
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
          <FormProvider renderers={fluentRenderers}>
            <FluentLooksProvider
              looks={{
                group: { w: { body: (st) => ({ display: "flex", flexDirection: st.width >= 600 ? "row" : "column" }) } },
                field: { w: { shell: (st) => ({ marginBottom: st.width >= 600 ? "21px" : "7px" }) } },
                text: { w: { style: (st) => ({ letterSpacing: st.width >= 600 ? "3px" : "1px" }) } },
              }}
            >
              <Form>
                <Section title="T" look="w">
                  <TextDisplay text="x" look="w" />
                </Section>
                <TextField field={ctx.newControl("")} id="t" label="N" look="w" />
              </Form>
            </FluentLooksProvider>
          </FormProvider>
        </ControlContextProvider>,
      ),
    );
    const body = () => document.querySelector('[role="heading"]')!.nextElementSibling as HTMLElement;
    const shell = () => document.querySelector<HTMLElement>('[data-look="w"].fui-Field')!;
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
          <FormProvider renderers={fluentRenderers}>
            <FluentLooksProvider
              looks={{
                group: { a: { body: { display: "flex", flexDirection: "row" } }, b: { body: { gap: "9px" } } },
                field: {
                  a: { shell: { marginBottom: "13px" }, control: { borderRadius: "11px" } },
                  b: { control: { borderRadius: "5px" }, text: { fontStyle: "italic" } },
                },
                text: { a: { weight: "bold", style: { letterSpacing: "3px" } }, b: { style: { fontStyle: "italic" } } },
                action: { a: { shape: "circular", style: { opacity: 0.4 } }, b: { style: { letterSpacing: "2px" } } },
              }}
            >
              <Form>
                <Section title="T" look={["a", "b"]}>
                  <TextDisplay text="x" look={["a", "b"]} />
                </Section>
                <TextField field={ctx.newControl("")} id="t" label="N" look={["a", "b"]} />
                <Action actionId="go" text="Go" look={["a", "b"]} />
              </Form>
            </FluentLooksProvider>
          </FormProvider>
        </ControlContextProvider>,
      ),
    );
    const body = document.querySelector('[role="heading"]')!.nextElementSibling as HTMLElement;
    expect([body.style.flexDirection, body.style.gap]).toEqual(["row", "9px"]);
    const input = document.getElementById("t")!;
    expect(document.querySelector<HTMLElement>('.fui-Field[data-look="a b"]')!.style.marginBottom).toBe("13px");
    expect(input.closest(".fui-Input")!.getAttribute("style")).toContain("border-radius: 5px");
    expect(input.style.fontStyle).toBe("italic");
    const text = [...document.querySelectorAll<HTMLElement>("span")].find((e) => e.textContent === "x")!;
    expect([text.style.letterSpacing, text.style.fontStyle]).toEqual(["3px", "italic"]);
    const go = [...document.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent === "Go")!;
    expect([go.style.opacity, go.style.letterSpacing]).toEqual(["0.4", "2px"]);
  });

  it("draws a group Fluent's looks name from Fluent alone, a field only the html looks name from its classes", () => {
    const classes = {
      card: { shell: "html-wrap", control: "html-body" },
      plain: { shell: "html-shell", control: "html-frame", text: "html-text", label: "html-label" },
    };
    act(() =>
      root.render(
        <ControlContextProvider value={ctx}>
          <FormProvider renderers={fluentRenderers}>
            <FluentLooksProvider looks={{ group: { card: { body: { gap: "7px" } } } }}>
              <FormLooksProvider looks={classes}>
                <Form>
                  <Section title="T" look="card">
                    <TextField field={ctx.newControl("")} id="t" label="N" look="plain" />
                  </Section>
                </Form>
              </FormLooksProvider>
            </FluentLooksProvider>
          </FormProvider>
        </ControlContextProvider>,
      ),
    );
    // Fluent's own look of a name is the whole: none of the html look's classes beneath it.
    const body = document.querySelector('[role="heading"]')!.nextElementSibling as HTMLElement;
    expect(body.style.gap).toBe("7px");
    expect(container.querySelector(".html-wrap, .html-body")).toBeNull();
    // A name only the html looks hold is drawn from them, on Fluent's own elements.
    const input = document.getElementById("t")!;
    expect(input.classList.contains("html-text")).toBe(true);
    expect(input.closest(".fui-Input")!.classList.contains("html-frame")).toBe(true);
    expect(input.closest(".fui-Field")!.classList.contains("html-shell")).toBe(true);
    expect(document.getElementById(fieldLabelId("t"))!.classList.contains("html-label")).toBe(true);
  });

  // Field is a grid, so whatever sits between it and the control is a grid
  // item with `min-width: auto`: held at the control's intrinsic width (a
  // text input's ~20 characters) and run past a narrow column even when the
  // control itself has `min-width: 0`. happy-dom does no layout, so this pins
  // the style on each such wrapper rather than measuring a width.
  it("lets every wrapper between Field and the control shrink", () => {
    const fill = { width: "100%", minWidth: 0 };
    mount(
      <>
        {/* The tooltip's anchor. */}
        <FieldDefaults errorPlacement="tooltip">
          <TextField field={ctx.newControl("")} id="tip" label="Tip" style={fill} shellStyle={fill} />
        </FieldDefaults>
        {/* Adornments beside a Textarea and a Select; a trailing label. */}
        <TextField field={ctx.newControl("")} id="area" label="Area" multiline startIcon="$" />
        <SelectField field={ctx.newControl("")} id="sel" label="Sel" options={[{ name: "A", value: "a" }]} startIcon="$" />
        <CheckboxField field={ctx.newControl(false)} id="chk" label="Chk" />
      </>,
    );
    for (const id of ["tip", "area", "sel", "chk"]) {
      const control = document.getElementById(id)!;
      const field = control.closest(".fui-Field")!;
      // Field's own child on the way up from the control.
      let e = control;
      while (e.parentElement !== field) e = e.parentElement!;
      expect([id, getComputedStyle(e).minWidth]).toEqual([id, "0"]);
      // Not vacuous: a wrapper of ours, not Fluent's own frame or control.
      expect([id, /fui-(Input|Textarea|Select|Checkbox)\b/.test(e.className)]).toEqual([id, false]);
    }
  });

  it("draws the frame as Fluent's own Input, the control in its slot", () => {
    mount(
      <TextField
        field={ctx.newControl("")}
        id="name"
        label="Name"
        startIcon={<span data-start="">$</span>}
        endIcon={<span data-end="">.00</span>}
      />,
    );
    const input = container.querySelector<HTMLInputElement>("#name")!;
    const frame = input.parentElement!;
    expect(frame.classList.contains("fui-Input")).toBe(true);
    // Fluent's own adornment slots, inside its border; one control.
    expect(frame.querySelector("[data-start]")).not.toBeNull();
    expect(frame.querySelector("[data-end]")).not.toBeNull();
    expect(container.querySelectorAll("input")).toHaveLength(1);
    // Fluent's styling of the control reaches it through the slot.
    expect(input.classList.contains("fui-Input__input")).toBe(true);
  });

  it("styles the frame invalid from the slot's aria-invalid", () => {
    const c = ctx.newControl<string | undefined>(undefined);
    mount(<TextField field={c} id="f" label="F" required />);
    const valid = container.querySelector("#f")!.parentElement!.className;
    act(() => ctx.update((wc) => wc.setTouched(c, true)));
    const input = container.querySelector("#f")!;
    expect(input.getAttribute("aria-invalid")).toBe("true");
    // Fluent adds its invalid classes to the root only from the slot's props.
    expect(input.parentElement!.className).not.toBe(valid);
  });

  it("draws a warning tone as Fluent's warning: its icon, the message, the frame and select borders, still aria-invalid", () => {
    const text = ctx.newControl<string | undefined>("x");
    const sel = ctx.newControl<string | undefined>("a");
    const red = ctx.newControl<string | undefined>("x");
    const plain = ctx.newControl<string | undefined>("x");
    const opts = [{ name: "A", value: "a" }];
    mount(
      <>
        <FieldDefaults errorTone={() => "warning"}>
          <TextField field={text} id="t" label="T" />
          <SelectField field={sel} id="s" label="S" options={opts} />
        </FieldDefaults>
        <TextField field={red} id="r" label="R" />
        <TextField field={plain} id="p" label="P" />
      </>,
    );
    const frame = (id: string) => document.getElementById(id)!.parentElement!.className;
    const validFrame = frame("p");
    const validSelect = document.getElementById("s")!.className;
    act(() =>
      ctx.update((wc) => {
        for (const c of [text, sel, red]) {
          wc.setError(c, "default", "Too far");
          wc.setTouched(c, true);
        }
      }),
    );
    // Still a validation message: invalid and described by it.
    for (const id of ["t", "s", "r"]) {
      const el = document.getElementById(id)!;
      expect([id, el.getAttribute("aria-invalid")]).toEqual([id, "true"]);
      expect([id, el.getAttribute("aria-describedby")]).toEqual([id, fieldErrorId(id)]);
    }
    const message = (id: string) => document.getElementById(fieldErrorId(id))!;
    // Fluent's warning icon, and the message coloured as a warning.
    expect(message("t").style.color).toBe("var(--colorPaletteYellowForeground2)");
    expect(message("r").style.color).toBe("");
    const icon = (id: string) =>
      message(id).querySelector(".fui-Field__validationMessageIcon")?.className;
    expect(icon("t")).toBeTruthy();
    expect(icon("t")).not.toBe(icon("r"));
    // The border: a warning frame is neither valid nor drawn as the error frame.
    expect(frame("t")).not.toBe(validFrame);
    expect(frame("t")).not.toBe(frame("r"));
    expect(document.getElementById("s")!.className).not.toBe(validSelect);
  });

  it("draws a warning tone in the tooltip placement in the warning colours", () => {
    const warn = ctx.newControl<string | undefined>("x");
    const err = ctx.newControl<string | undefined>("x");
    mount(
      <FieldDefaults errorPlacement="tooltip">
        <TextField field={warn} id="w" label="W" errorTone="warning" />
        <TextField field={err} id="e" label="E" />
      </FieldDefaults>,
    );
    act(() =>
      ctx.update((wc) => {
        for (const c of [warn, err]) {
          wc.setError(c, "default", "Check this");
          wc.setTouched(c, true);
        }
      }),
    );
    const tip = (id: string) => {
      act(() => document.getElementById(id)!.focus());
      const content = [...document.querySelectorAll<HTMLElement>(".fui-Tooltip__content")].find(
        (e) => e.textContent === "Check this" && e.style.backgroundColor,
      )!;
      const bg = content.style.backgroundColor;
      act(() => document.getElementById(id)!.blur());
      return bg;
    };
    expect(tip("w")).toBe("var(--colorPaletteYellowBackground1)");
    expect(tip("e")).toBe("var(--colorStatusDangerBackground3)");
    // In the description either way, and still invalid.
    expect(document.getElementById("w")!.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(fieldErrorId("w"))!.textContent).toBe("Check this");
  });

  it("describes a field by the contract's ids alone, with none of Field's", () => {
    const c = ctx.newControl<string | undefined>(undefined);
    mount(<TextField field={c} id="f" label="F" required helpText="Help" />);
    const input = container.querySelector("#f")!;
    // Left to Field's context: "error help" prepended, an aria-labelledby
    // added, and the label's `for` pointing at an id of Field's own.
    expect(input.getAttribute("aria-describedby")).toBe(fieldHelpId("f"));
    expect(input.hasAttribute("aria-labelledby")).toBe(false);
    expect(container.querySelector("label")!.htmlFor).toBe("f");
    act(() => ctx.update((wc) => wc.setTouched(c, true)));
    expect(input.getAttribute("aria-describedby")).toBe(fieldErrorId("f"));
    // Read through the description, not announced as an alert of its own.
    expect(document.getElementById(fieldErrorId("f"))!.getAttribute("role")).toBeNull();
  });

  it("describes a radio group once, not every radio in it", () => {
    mount(
      <RadioField
        field={ctx.newControl<string | undefined>(undefined)}
        id="r"
        label="R"
        helpText="Help"
        options={[
          { name: "A", value: "a" },
          { name: "B", value: "b" },
        ]}
      />,
    );
    const described = [...container.querySelectorAll("[aria-describedby]")];
    expect(described.map((e) => e.getAttribute("role"))).toEqual(["radiogroup"]);
  });

  it("keeps a closed dialog mounted but inert, and returns focus on a programmatic close", () => {
    const open = ctx.newControl(false);
    mount(
      <>
        <Action actionId="open" text="Open" onClick={() => void set(open, true)} />
        <Dialog open={open} title="Details">
          <TextField field={ctx.newControl("")} id="inside" />
        </Dialog>
      </>,
    );
    const inside = document.getElementById("inside")!;
    const surface = inside.closest('[role="dialog"]')!;
    // Fluent hides it with opacity and aria-hidden only: without `inert`
    // the field inside would still take focus, invisible.
    expect([surface.getAttribute("aria-hidden"), surface.hasAttribute("inert")]).toEqual([
      "true",
      true,
    ]);
    const opener = container.querySelector<HTMLButtonElement>("button")!;
    // Lifted before Fluent moves focus in on open: a browser refuses focus
    // to an inert element, so focus would stay on the opener. happy-dom does
    // not, so what is checked is the surface's state when focus arrives.
    const inertOnFocus: boolean[] = [];
    surface.addEventListener("focusin", () => inertOnFocus.push(surface.hasAttribute("inert")));
    act(() => opener.focus());
    act(() => opener.click());
    expect(surface.hasAttribute("inert")).toBe(false);
    expect(surface.contains(document.activeElement)).toBe(true);
    expect(inertOnFocus).toEqual([false]);
    act(() => inside.focus());
    set(open, false);
    expect(document.getElementById("inside")).toBe(inside);
    expect(surface.hasAttribute("inert")).toBe(true);
    expect(document.activeElement).toBe(opener);
  });

  it("leaves no focus trap on a dialog once it has closed", () => {
    const open = ctx.newControl(false);
    mount(
      <Dialog open={open} title="Details">
        <TextField field={ctx.newControl("")} id="inside" />
      </Dialog>,
    );
    const surface = document.getElementById("inside")!.closest('[role="dialog"]')!;
    const modalizer = () => JSON.parse(surface.getAttribute("data-tabster") ?? "{}").modalizer;
    expect(modalizer()).toBeUndefined();
    set(open, true);
    // Modal while open: tabster traps focus in the surface.
    expect(modalizer()?.isTrapped).toBe(true);
    set(open, false);
    // Fluent keeps the modalizer on a closed surface that stays mounted, and
    // tabster then blurs any field a user clicks outside it — the surface is
    // inert, so focus lands on the body. Only a click: `el.focus()` is let
    // through. What is checked is the attribute tabster reads, since
    // happy-dom's TreeWalker never visits a node its filter skips, so tabster
    // finds no modalizer here and the blur cannot be reproduced.
    expect(modalizer()).toBeUndefined();
    // The restorer, which returns focus, stays.
    expect(JSON.parse(surface.getAttribute("data-tabster")!).restorer).toBeDefined();
    // Fluent draws no backdrop for a non-modal dialog by default, which would
    // drop it at once on close rather than fading it out.
    expect(document.querySelectorAll(".fui-DialogSurface__backdrop")).toHaveLength(1);
  });

  it("supplies a theme only when the host has none", () => {
    mount(<TextField field={ctx.newControl("")} id="f" />);
    expect(container.querySelectorAll(".fui-FluentProvider")).toHaveLength(1);
    act(() =>
      root.render(
        <FluentProvider theme={webDarkTheme} id="host">
          {form(<TextField field={ctx.newControl("")} id="g" />)}
        </FluentProvider>,
      ),
    );
    // A second themed provider would replace the host's theme.
    expect(container.querySelectorAll(".fui-FluentProvider")).toHaveLength(1);
    expect(document.getElementById("g")!.closest(".fui-FluentProvider")!.id).toBe("host");
  });

  it("wires the tab strip to panels it does not own, a hidden tab off it", () => {
    mount(
      <Tabs
        items={[
          { key: "a", title: "A", children: <p>pa</p> },
          { key: "b", title: "B", children: <p>pb</p> },
          { key: "c", title: "C", hidden: true, children: <p>pc</p> },
        ]}
      />,
    );
    const tabs = [...container.querySelectorAll('[role="tab"]')];
    // By id: Fluent draws each title twice, one copy reserving bold width.
    expect(tabs.map((t) => t.id.replace(/.*-tab-/, ""))).toEqual(["a", "b"]);
    for (const t of tabs) {
      const panel = document.getElementById(t.getAttribute("aria-controls")!)!;
      expect(panel.getAttribute("role")).toBe("tabpanel");
      expect(panel.getAttribute("aria-labelledby")).toBe(t.id);
    }
    // Every panel mounted, the hidden tab's included.
    expect(container.querySelectorAll('[role="tabpanel"]')).toHaveLength(3);
  });

  it("colours a toned display from Fluent's status tokens", () => {
    mount(<TextDisplay text="Bad" tone="error" />);
    const shell = document.querySelector<HTMLElement>('[data-tone="error"]')!;
    expect(shell.style.color).toBe("var(--colorStatusDangerForeground1)");
    // Fluent's Text sets a colour of its own; it must inherit the tone.
    expect(shell.querySelector<HTMLElement>(".fui-Text")!.style.color).toBe("inherit");
  });

  it("sets section titles in Fluent's type ramp, sized for a form", () => {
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
      "var(--fontSizeBase500)",
    ]);
    expect([heading("Inner").getAttribute("aria-level"), heading("Inner").style.fontSize]).toEqual([
      "3",
      "var(--fontSizeBase400)",
    ]);
  });

  it("offers no empty choice on a required select that has a value", () => {
    const opts = [{ name: "A", value: "a" }];
    mount(
      <>
        <SelectField field={ctx.newControl<string | undefined>("a")} id="req" options={opts} required />
        <SelectField field={ctx.newControl<string | undefined>("a")} id="opt" options={opts} />
        <SelectField field={ctx.newControl<string | undefined>(undefined)} id="unset" options={opts} required />
      </>,
    );
    const empty = (id: string) =>
      [...document.querySelectorAll<HTMLOptionElement>(`#${id} option`)].filter((o) => o.value === "").length;
    // Still offered while empty: a native <select> shows its first option.
    expect([empty("req"), empty("opt"), empty("unset")]).toEqual([0, 1, 1]);
  });

  it("shows a busy action with a spinner, Fluent's Button having no loading state", async () => {
    let finish!: () => void;
    mount(
      <Action
        actionId="save"
        text="Save"
        onClick={() => new Promise<void>((r) => (finish = r))}
      />,
    );
    const button = container.querySelector("button")!;
    act(() => button.click());
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.querySelector(".fui-Spinner")).not.toBeNull();
    await act(async () => finish());
    expect(button.querySelector(".fui-Spinner")).toBeNull();
  });
});
