import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { untrackedRead as rc, type Control } from "@rx-controls/core";
import {
  ControlContextProvider,
  createControlContext,
  type ControlContext,
} from "@rx-controls/react";
import {
  Action,
  CheckboxField,
  CheckListField,
  Contents,
  DisplayOnlyField,
  Dialog,
  Disclosure,
  Elements,
  Feed,
  Form,
  FormProvider,
  FormRenderers as FormRenderersOverride,
  Section,
  type GroupRenderProps,
  HtmlDisplay,
  IconDisplay,
  ImageDisplay,
  InlineGroup,
  RadioField,
  RichText,
  SelectField,
  Tabs,
  type TabsProps,
  TextDisplay,
  TextField,
  FormLooksProvider,
  type ClassLooks,
  useFormValidation,
  useWizard,
  Wizard,
  type FormRenderers,
  type ValidationScope,
  DateInputProvider,
  type DateInputProps,
  FieldDefaults,
} from "@rx-controls/forms-react";
import { JsonForm } from "@rx-controls/forms-json";
import { Stars } from "./widgets/Stars.js";
import { PetCards } from "./widgets/PetCards.js";
import { demoControls, demoSchema } from "./fixtures/demoForm.js";

/** An implementation under test. */
export interface Implementation {
  /** For the test names. */
  name: string;
  /** What it draws with. */
  renderers: FormRenderers;
  /** Providers it needs above the form beyond its own `root` — a theme. */
  wrap?: (node: ReactNode) => ReactNode;
  /**
   * Its theme naming four looks, around `node`: a text look `lead`, a
   * group look `card`, an action look `quiet` and an image look
   * `rounded`, each drawn differently from the base look — however the
   * implementation says looks.
   */
  looks: (node: ReactNode) => ReactNode;
  /**
   * What its platform cannot do, so the suite holds it to what it can
   * instead. None on the web; React Native has all three.
   */
  limits?: {
    /**
     * A dialog's content cannot keep one node across opening and closing —
     * React Native's Modal mounts its content only while visible. It is
     * still mounted, validating and out of reach while closed.
     */
    dialogMovesContent?: boolean;
    /** No form element: a `<Form onSubmit>` submits through its submit action. */
    noFormElement?: boolean;
    /** An html display draws its markup as native text — paragraphs, emphasis, links — not as html elements. */
    htmlAsText?: boolean;
    /**
     * It cannot draw a look given as classes, which is what the JSON loader makes
     * of a legacy control's class slots. It says so once per look instead, and the
     * suite lets the fixture form's carry on without failing on that message.
     */
    classLooks?: boolean;
    /**
     * A feed asks for more only as its own list scrolls to the end (React
     * Native's `FlatList`, `onEndReached`), which the suite cannot drive: it
     * draws no "Load more" action to press.
     */
    feedScrollsItself?: boolean;
    /**
     * Picked fields (`date`, `datetime`, `time`) come from the platform's theme — React Native's
     * `date.picker` — not from `DateInputProvider` and the browser's own inputs.
     */
    pickersFromTheme?: boolean;
    /**
     * No hover to show a tooltip on: `errorPlacement: "tooltip"` draws the
     * error below the control, as `below` does (React Native). The control
     * is still invalid and described by it.
     */
    noTooltips?: boolean;
  };
}

// React 19 warns unless this is set for `act()`.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const options = [
  { name: "Ay", value: "a" },
  { name: "Bee", value: "b" },
];

/**
 * The conformance suite: what the contract promises, asserted the same way
 * under every implementation. It reads the DOM only through what every
 * implementation must produce — an input by its id, a label's text, a button
 * by its name, `role="tab"` — and searches `document` rather than the
 * container, since a library may portal a dialog out of it. Every case also
 * fails on anything printed to the console: a library's deprecation warning
 * or a React key warning is a defect even when the behaviour is right.
 *
 * Library-specific failure modes — MUI's notch and `inputComponent`, Ant's
 * token chrome — are tested in the implementation's own package, beside this.
 */
export function describeConformance(impl: Implementation): void {
  describe(`${impl.name}: conformance`, () => {
    let ctx: ControlContext;
    let root: Root;
    let container: HTMLDivElement;
    let logged: string[];
    let validation: ValidationScope;

    beforeEach(() => {
      logged = [];
      for (const level of ["error", "warn"] as const)
        vi.spyOn(console, level).mockImplementation((...a: unknown[]) => {
          logged.push(a.map(String).join(" "));
        });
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

    function Owner({ children }: { children: ReactNode }) {
      validation = useFormValidation();
      return <Form validation={validation}>{children}</Form>;
    }
    const mount = (ui: ReactNode) => {
      const tree = (
        <FormProvider renderers={impl.renderers}>
          <Owner>{ui}</Owner>
        </FormProvider>
      );
      act(() =>
        root.render(
          <ControlContextProvider value={ctx}>
            {impl.wrap ? impl.wrap(tree) : tree}
          </ControlContextProvider>,
        ),
      );
    };
    const byId = <E extends HTMLElement>(id: string) =>
      document.getElementById(id) as E | null;
    const text = () => document.body.textContent ?? "";
    /**
     * In the document and drawn: neither it nor an ancestor hidden,
     * `display: none` or `visibility: hidden` (which also takes it out of the
     * accessibility tree).
     */
    const onScreen = (el: Element | null | undefined) => {
      if (!el) return false;
      if (getComputedStyle(el).visibility === "hidden") return false;
      for (let e: Element | null = el; e; e = e.parentElement)
        if ((e as HTMLElement).hidden || getComputedStyle(e).display === "none")
          return false;
      return true;
    };
    // Visually hidden: in the tree, clipped to nothing — by an inline style
    // or a library's screen-reader-only class.
    const clipped = (el: Element | null) => {
      for (let e = el; e; e = e.parentElement) {
        const st = (e as HTMLElement).style;
        if (st?.clipPath === "inset(50%)" || /^rect\(0/.test(st?.clip ?? ""))
          return true;
        if (/\b(sr-only|visually-hidden|visuallyhidden)\b/.test(e.className.toString()))
          return true;
      }
      return false;
    };
    const buttonNamed = (name: string) =>
      [...document.querySelectorAll("button")].find(
        (b) => b.textContent?.trim() === name || b.getAttribute("aria-label") === name,
      ) as HTMLButtonElement | undefined;
    const set = <T,>(c: Control<T>, v: T) =>
      act(() => ctx.update((wc) => wc.setValue(c, v)));
    /**
     * The checkboxes or radios drawn: native inputs, or elements with the
     * role — React Native's, through react-native-web. Either is the control
     * a screen reader announces.
     */
    const choices = (kind: "checkbox" | "radio") => [
      ...container.querySelectorAll<HTMLElement>(`input[type="${kind}"], [role="${kind}"]`),
    ];
    const isChecked = (el: HTMLElement) =>
      el instanceof HTMLInputElement ? el.checked : el.getAttribute("aria-checked") === "true";
    // Text as assistive technology reads it: aria-hidden decoration (a
    // required marker) left out.
    const readable = (el: Element) => {
      const copy = el.cloneNode(true) as Element;
      copy.querySelectorAll('[aria-hidden="true"]').forEach((h) => h.remove());
      return copy.textContent!.replace(/\s+/g, " ").trim();
    };
    // A name from content, as assistive technology computes it: an
    // aria-hidden subtree left out, an element with aria-label read as it.
    const nameFromContent = (el: Element): string => {
      const walk = (n: Node): string => {
        if (n.nodeType === Node.TEXT_NODE) return n.textContent ?? "";
        if (!(n instanceof Element) || n.getAttribute("aria-hidden") === "true") return "";
        const label = n.getAttribute("aria-label");
        return label !== null ? ` ${label} ` : [...n.childNodes].map(walk).join("");
      };
      return walk(el).replace(/\s+/g, " ").trim();
    };
    const texts = (ids: string) =>
      ids
        .split(/\s+/)
        .map((id) => {
          const el = document.getElementById(id);
          return el ? readable(el) : `(no #${id})`;
        })
        .join(" ");
    // What assistive technology reads off the control that is described:
    // its name — aria-labelledby, else a label for it or around it — and
    // the text of the elements its aria-describedby names, which must exist.
    const read = () =>
      [...container.querySelectorAll("[aria-describedby]")].map((el) => {
        const by = el.getAttribute("aria-labelledby");
        const forIt = el.id
          ? container.querySelector(`label[for="${CSS.escape(el.id)}"]`)
          : null;
        const labelEl = forIt ?? el.closest("label");
        const name = by
          ? texts(by)
          : (el.getAttribute("aria-label") ??
            (labelEl ? readable(labelEl) : "(no name)"));
        return {
          name,
          description: texts(el.getAttribute("aria-describedby")!),
          invalid: el.getAttribute("aria-invalid") === "true",
          required: el.getAttribute("aria-required") === "true",
        };
      });
    /** Out of the Tab order: inert, hidden, in a closed `<dialog>`, or not drawn. */
    const outOfReach = (el: Element) => {
      if (el.closest("[inert], [hidden], dialog:not([open])")) return true;
      for (let n: Element | null = el; n; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (cs.display === "none" || cs.visibility === "hidden") return true;
      }
      return false;
    };
    const click = (el: Element) => act(() => (el as HTMLElement).click());
    const type = (el: HTMLInputElement | HTMLTextAreaElement, value: string) => {
      const proto =
        el instanceof HTMLTextAreaElement
          ? HTMLTextAreaElement.prototype
          : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value")!.set!;
      act(() => {
        setter.call(el, value);
        el.dispatchEvent(new Event("input", { bubbles: true }));
      });
    };
    const blur = (el: HTMLElement) =>
      act(() => {
        el.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
        el.dispatchEvent(new FocusEvent("blur"));
      });
    const flush = (ms = 0) =>
      act(async () => {
        await new Promise((r) => setTimeout(r, ms));
      });

    it("draws a text field that takes typing and keeps its input across keystrokes", () => {
      const name = ctx.newControl("");
      mount(<TextField field={name} id="name" label="Name" helpText="Your given name" />);
      expect(text()).toContain("Name");
      expect(text()).toContain("Your given name");
      const input = byId<HTMLInputElement>("name")!;
      type(input, "A");
      type(input, "Ad");
      type(input, "Ada");
      expect(rc.getValue(name)).toBe("Ada");
      // The same element all the way: a control slot that remounts on every
      // keystroke loses focus and caret.
      expect(byId("name")).toBe(input);
      expect(input.value).toBe("Ada");
    });

    it("shows a required field's message once it is touched", () => {
      const name = ctx.newControl("");
      mount(<TextField field={name} id="name" label="Name" required />);
      expect(text()).not.toContain("Please enter a value");
      blur(byId("name")!);
      expect(text()).toContain("Please enter a value");
      // Read through the control's description, not announced on its own: a
      // live region per invalid field would talk over the form's own
      // (Fluent's Field makes its message an alert unless told not to).
      const error = document.getElementById(byId("name")!.getAttribute("aria-describedby")!)!;
      expect(error.closest('[role="alert"], [role="status"], [aria-live]')).toBeNull();
    });

    it("locks a field in a disabled form", () => {
      const name = ctx.newControl("x");
      act(() =>
        root.render(
          <ControlContextProvider value={ctx}>
            {(impl.wrap ?? ((n: ReactNode) => n))(
              <FormProvider renderers={impl.renderers}>
                <Form disabled>
                  <TextField field={name} id="name" label="Name" />
                </Form>
              </FormProvider>,
            )}
          </ControlContextProvider>,
        ),
      );
      expect(byId<HTMLInputElement>("name")!.disabled).toBe(true);
    });

    it("ticks a set of choices into an array, and refuses an empty one when required", () => {
      const v = ctx.newControl<string[] | undefined>(undefined);
      mount(
        <CheckListField
          field={v}
          label="Reasons"
          required
          requiredMessage="Pick one"
          options={[
            { name: "Ay", value: "a" },
            { name: "Bee", value: "b" },
          ]}
        />,
      );
      const box = (name: string) =>
        choices("checkbox").find(
          // Its label: around it, or one `for` it (Fluent's is a sibling), or
          // its own name.
          (i) =>
            (
              (i.id
                ? container.querySelector(`label[for="${CSS.escape(i.id)}"]`)
                : null) ?? i.closest("label")
            )?.textContent?.includes(name) || i.getAttribute("aria-label")?.includes(name),
        )!;
      click(box("Bee"));
      click(box("Ay"));
      expect(rc.getValue(v)).toEqual(["b", "a"]);
      expect(isChecked(box("Ay"))).toBe(true);
      click(box("Bee"));
      click(box("Ay"));
      expect(rc.getValue(v)).toEqual([]);
      act(() => ctx.update((wc) => wc.setTouched(v, true)));
      expect(text()).toContain("Pick one");
    });

    for (const [kind, input, widget] of [
      [
        "a set of choices",
        "checkbox",
        (v: Control<string[] | undefined>) => (
          <CheckListField field={v} label="Reasons" required options={options} />
        ),
      ],
      [
        "a radio",
        "radio",
        (v: Control<string | undefined>) => (
          <RadioField field={v} label="Pick" required options={options} />
        ),
      ],
    ] as const)
      it(`touches ${kind} when focus leaves it, not when it moves between its options`, () => {
        const v = ctx.newControl<never>(undefined as never);
        mount(
          <>
            {widget(v)}
            <button type="button">Elsewhere</button>
          </>,
        );
        const [first, second] = choices(input);
        const focusOut = (from: HTMLElement, to: HTMLElement) =>
          act(() => {
            from.dispatchEvent(
              new FocusEvent("focusout", { bubbles: true, relatedTarget: to }),
            );
          });
        // A move inside must not touch it: in a centred dialog, the required
        // error appearing mid-click shifts the option away from the pointer.
        focusOut(first, second);
        expect(rc.isTouched(v)).toBe(false);
        focusOut(second, buttonNamed("Elsewhere")!);
        expect(rc.isTouched(v)).toBe(true);
      });

    it("toggles a checkbox", () => {
      const ok = ctx.newControl(false);
      mount(<CheckboxField field={ok} id="ok" label="Agree" />);
      expect(text()).toContain("Agree");
      click(choices("checkbox")[0]!);
      expect(rc.getValue(ok)).toBe(true);
    });

    it("selects a radio option, and draws each option's content", () => {
      const v = ctx.newControl<string | undefined>(undefined);
      mount(
        <RadioField field={v} id="r" label="Pick" options={options}>
          {(o) => <TextDisplay text={`about ${o.name}`} />}
        </RadioField>,
      );
      expect(text()).toContain("about Bee");
      const radios = choices("radio");
      expect(radios).toHaveLength(2);
      click(radios[1]);
      expect(rc.getValue(v)).toBe("b");
    });

    it("shows the chosen option of a select", () => {
      const v = ctx.newControl<string | undefined>(undefined);
      mount(<SelectField field={v} id="s" label="Pick" options={options} />);
      set(v, "b");
      expect(text()).toContain("Bee");
    });

    it("names and describes every control through the accessibility tree", () => {
      const opts = [
        { name: "Ay", value: "a" },
        { name: "Bee", value: "b" },
      ];
      const cases: [string, (c: Control<any>) => ReactNode][] = [
        ["text", (c) => <TextField field={c} label="Text name" required requiredMessage="Needed" helpText="Help" />],
        ["select", (c) => <SelectField field={c} label="Select name" options={opts} required requiredMessage="Needed" helpText="Help" />],
        ["radio", (c) => <RadioField field={c} label="Radio name" options={opts} required requiredMessage="Needed" helpText="Help" />],
        ["checkbox", (c) => <CheckboxField field={c} label="Check name" required requiredMessage="Needed" helpText="Help" />],
        ["checklist", (c) => <CheckListField field={c} label="Checklist name" options={opts} required requiredMessage="Needed" helpText="Help" />],
      ];
      // A set of choices is one group, named and described; a field, none.
      // (A library's decoration — MUI's notch is a fieldset — is aria-hidden.)
      const groups = () =>
        [...container.querySelectorAll('fieldset, [role="group"], [role="radiogroup"]')].filter(
          (el) => !el.closest('[aria-hidden="true"]'),
        ).length;
      for (const [kind, ui] of cases) {
        const c = ctx.newControl<unknown>(undefined);
        mount(ui(c));
        const label = `${kind[0]!.toUpperCase()}${kind.slice(1)} name`.replace(
          "Checkbox",
          "Check",
        );
        // The exact name — the marker is not part of it — and required said
        // by the control. ARIA has neither aria-invalid nor aria-required on
        // role="group", so a check list's group is described as required
        // (first, before the help or error) and its checkboxes carry invalid.
        const group = kind === "checklist";
        const said = (d: string) => (group ? `Required ${d}` : d);
        const named = (description: string, invalid: boolean) => [
          kind,
          [{ name: label, description: said(description), invalid, required: !group }],
        ];
        expect([kind, read()]).toEqual(named("Help", false));
        expect([kind, groups()]).toEqual([
          kind,
          kind === "radio" || kind === "checklist" ? 1 : 0,
        ]);
        act(() => ctx.update((wc) => wc.setTouched(c, true)));
        expect([kind, read()]).toEqual(named("Needed", !group));
        if (group)
          expect(
            choices("checkbox").map((b) =>
              b.getAttribute("aria-invalid"),
            ),
          ).toEqual(["true", "true"]);
      }
    });

    it("names a field by a label it does not draw (hideLabel)", () => {
      const opts = [
        { name: "Ay", value: "a" },
        { name: "Bee", value: "b" },
      ];
      const cases: [string, (c: Control<any>) => ReactNode][] = [
        ["text", (c) => <TextField field={c} id="f" label="Text name" hideLabel required helpText="Help" />],
        ["select", (c) => <SelectField field={c} id="f" label="Select name" hideLabel options={opts} required helpText="Help" />],
        ["radio", (c) => <RadioField field={c} id="f" label="Radio name" hideLabel options={opts} required helpText="Help" />],
        ["checkbox", (c) => <CheckboxField field={c} id="f" label="Check name" hideLabel required helpText="Help" />],
        ["checklist", (c) => <CheckListField field={c} id="f" label="Checklist name" hideLabel options={opts} required helpText="Help" />],
      ];
      for (const [kind, ui] of cases) {
        mount(ui(ctx.newControl<unknown>(undefined)));
        const label = `${kind[0]!.toUpperCase()}${kind.slice(1)} name`.replace("Checkbox", "Check");
        // Named exactly as with a drawn label, described the same.
        expect([kind, read().map((r) => [r.name, r.description])]).toEqual([
          kind,
          [[label, kind === "checklist" ? "Required Help" : "Help"]],
        ]);
        // The label is under its id and not drawn — or, where a platform
        // names a control by a string, not there at all — and with it goes the
        // required marker: nothing on screen reads the label's words.
        const el = byId("f-label");
        expect([kind, !el || clipped(el)]).toEqual([kind, true]);
        const drawn = [...container.querySelectorAll("*")].filter(
          (e) =>
            !clipped(e) &&
            !e.closest('[aria-hidden="true"]') &&
            [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.includes(label)),
        );
        expect([kind, drawn.length]).toEqual([kind, 0]);
        act(() => root.render(null));
      }
    });

    it("shows a field's error in a tooltip on its control, still its description (errorPlacement)", async () => {
      const opts = [
        { name: "Ay", value: "a" },
        { name: "Bee", value: "b" },
      ];
      const cases: [string, (c: Control<any>) => ReactNode][] = [
        // A region's default, as a table opts in.
        ["text", (c) => (
          <FieldDefaults errorPlacement="tooltip">
            <TextField field={c} id="f" label="Amount" required requiredMessage="Needed" helpText="Help" />
          </FieldDefaults>
        )],
        // A field's own.
        ["select", (c) => <SelectField field={c} id="f" label="Pick" options={opts} required requiredMessage="Needed" errorPlacement="tooltip" />],
      ];
      // The error's words drawn where they can be seen: not clipped, not hidden.
      const shown = () =>
        [...document.querySelectorAll("*")].filter(
          (e) =>
            !clipped(e) &&
            onScreen(e) &&
            [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.includes("Needed")),
        ).length;
      // Never a live region: the description reads it with the field.
      const live = () =>
        [...document.querySelectorAll('[role="alert"], [role="status"], [aria-live]')].filter((e) =>
          e.textContent?.includes("Needed"),
        ).length;
      for (const [kind, ui] of cases) {
        const c = ctx.newControl<unknown>(undefined);
        mount(ui(c));
        act(() => ctx.update((wc) => wc.setTouched(c, true)));
        const control = byId("f")!;
        // Invalid and described by the error, whatever the placement.
        expect([kind, control.getAttribute("aria-invalid"), texts(control.getAttribute("aria-describedby")!)]).toEqual([
          kind,
          "true",
          "Needed",
        ]);
        expect([kind, live()]).toEqual([kind, 0]);
        if (impl.limits?.noTooltips) {
          // Drawn below, as `below` would.
          expect([kind, shown()]).toEqual([kind, 1]);
        } else {
          // Not in place: only the hidden copy, until hovered or focused.
          expect([kind, shown()]).toEqual([kind, 0]);
          act(() => {
            control.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
          });
          await flush(20);
          expect([kind, "hover", shown()]).toEqual([kind, "hover", 1]);
          act(() => {
            control.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }));
            control.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
          });
          await flush(20);
          expect([kind, "focus", shown()]).toEqual([kind, "focus", 1]);
          expect([kind, live()]).toEqual([kind, 0]);
        }
        // Answered: the error goes, tooltip and description both.
        set(c, kind === "text" ? "x" : "a");
        await flush(20);
        // The same control node throughout: the tooltip's anchor does not
        // come and go with the error.
        expect([kind, byId("f") === control]).toEqual([kind, true]);
        expect([kind, control.getAttribute("aria-invalid") === "true", text().includes("Needed")]).toEqual([
          kind,
          false,
          false,
        ]);
        act(() => root.render(null));
        await flush(20);
      }
    });

    it("names a collection by a label it does not draw (hideLabel)", () => {
      const pets = ctx.newControl([{ name: "Rex" }]);
      mount(
        <Elements field={pets} id="p" label="Pets" hideLabel required>
          {(row) => <TextField field={(row as Control<{ name: string }>).fields.name} label="Name" />}
        </Elements>,
      );
      // The legend is under its id and not drawn — or, where a platform names
      // by a string, not there at all — and nothing on screen reads its words.
      const el = byId("p-label");
      expect([el?.textContent?.includes("Pets") ?? true, !el || clipped(el)]).toEqual([true, true]);
      const drawn = [...container.querySelectorAll("*")].filter(
        (e) =>
          !clipped(e) &&
          !e.closest('[aria-hidden="true"]') &&
          [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.includes("Pets")),
      );
      expect(drawn).toHaveLength(0);
    });

    it("puts a field's help behind a button at the label's end, still its description (labelEnd)", () => {
      const opts = [
        { name: "Ay", value: "a" },
        { name: "Bee", value: "b" },
      ];
      const cases: [string, (c: Control<any>) => ReactNode][] = [
        ["text", (c) => <TextField field={c} label="Text name" helpText="Help words" helpPlacement="labelEnd" />],
        ["select", (c) => <SelectField field={c} label="Select name" options={opts} helpText="Help words" helpPlacement="labelEnd" />],
        ["radio", (c) => <RadioField field={c} label="Radio name" options={opts} helpText="Help words" helpPlacement="labelEnd" />],
        ["checkbox", (c) => <CheckboxField field={c} label="Check name" helpText="Help words" helpPlacement="labelEnd" />],
      ];
      for (const [kind, ui] of cases) {
        mount(ui(ctx.newControl<unknown>(undefined)));
        const label = `${kind[0]!.toUpperCase()}${kind.slice(1)} name`.replace("Checkbox", "Check");
        // The name stays exactly the label, and the help is still read with it.
        expect([kind, read().map((r) => [r.name, r.description])]).toEqual([kind, [[label, "Help words"]]]);
        // One button for it, named for help with the field's own words — two
        // on a page are told apart — outside every label element.
        const buttons = [...document.querySelectorAll('button, [role="button"]')].filter((b) =>
          b.getAttribute("aria-label")?.startsWith("Help"),
        );
        expect([
          kind,
          buttons.map((b) => b.getAttribute("aria-label")),
          buttons.some((b) => b.closest("label")),
        ]).toEqual([kind, [`Help: ${label}`], false]);
        act(() => root.render(null));
      }
    });

    it("puts words of the field's own on its labelEnd help button, and names the button by them (helpLabel)", () => {
      const opts = [
        { name: "Ay", value: "a" },
        { name: "Bee", value: "b" },
      ];
      const cases: [string, string, (c: Control<any>) => ReactNode][] = [
        ["text", "Text name", (c) => <TextField field={c} label="Text name" helpText="Help words" helpPlacement="labelEnd" helpLabel="Why ask?" />],
        ["select", "Select name", (c) => <SelectField field={c} label="Select name" options={opts} helpText="Help words" helpPlacement="labelEnd" helpLabel="Why ask?" />],
        ["radio", "Radio name", (c) => <RadioField field={c} label="Radio name" options={opts} helpText="Help words" helpPlacement="labelEnd" helpLabel="Why ask?" />],
        ["checkbox", "Check name", (c) => <CheckboxField field={c} label="Check name" helpText="Help words" helpPlacement="labelEnd" helpLabel="Why ask?" />],
      ];
      for (const [kind, label, ui] of cases) {
        mount(ui(ctx.newControl<unknown>(undefined)));
        // The field is still named by its label and described by its help.
        expect([kind, read().map((r) => [r.name, r.description])]).toEqual([kind, [[label, "Help words"]]]);
        // The button shows the words and is named by them, not by "Help: ‹label›", outside every label.
        const buttons = [...document.querySelectorAll('button, [role="button"]')].filter((b) =>
          b.textContent?.includes("Why ask?"),
        );
        expect([
          kind,
          buttons.map((b) => b.getAttribute("aria-label")),
          buttons.some((b) => b.closest("label")),
        ]).toEqual([kind, ["Why ask?"], false]);
        act(() => root.render(null));
      }
    });

    it("puts a collection's labelEnd help behind a button at its label's end, with its own words", () => {
      const pets = ctx.newControl([{ name: "Rex" }]);
      mount(
        <Elements field={pets} label="Pets" helpText="Help words" helpPlacement="labelEnd" helpLabel="Why ask?">
          {(row) => <TextField field={(row as Control<{ name: string }>).fields.name} label="Name" />}
        </Elements>,
      );
      // A collection's help sits where a field's does — the MAST app's "Linked Services" — not
      // under its rows: one button, showing and named by the words, outside every label.
      const buttons = [...document.querySelectorAll('button, [role="button"]')].filter((b) =>
        b.textContent?.includes("Why ask?"),
      );
      expect([buttons.map((b) => b.getAttribute("aria-label")), buttons.some((b) => b.closest("label"))]).toEqual([
        ["Why ask?"],
        false,
      ]);
    });

    it("draws a checkbox's label on the side it names, help after the label, in the order it is read", () => {
      const order = (id: string) => {
        const control = byId(id)!;
        // The label's words, not its element: a label that wraps the control
        // (html's, MUI's) begins before it while its words come after.
        const labelEl = document.getElementById(`${id}-label`)!;
        const label = [labelEl, ...labelEl.querySelectorAll("*")]
          .filter((e) => e.textContent?.trim() === "Commercial vessel")
          .pop()!;
        const help = [...document.querySelectorAll('button, [role="button"]')].find((b) =>
          b.getAttribute("aria-label")?.startsWith("Help"),
        )!;
        // Sorted by document order — the order focus and a screen reader take.
        return (
          [
            ["control", control],
            ["label", label],
            ["help", help],
          ] as [string, Element][]
        )
          .sort(([, a], [, b]) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
          .map(([n]) => n);
      };
      const box = (side?: "before" | "after") => (
        <CheckboxField
          field={ctx.newControl<boolean | undefined>(false)}
          id="box"
          label="Commercial vessel"
          helpText="Its UVI"
          helpPlacement="labelEnd"
          labelPosition={side}
        />
      );
      mount(box());
      expect(order("box")).toEqual(["control", "label", "help"]);
      act(() => root.render(null));
      mount(box("before"));
      expect(order("box")).toEqual(["label", "help", "control"]);
      // Either side, the label still names it.
      expect(read().map((r) => r.name)).toEqual(["Commercial vessel"]);
    });

    it("draws a display-only field's and a select's icons either side of the value", () => {
      const v = ctx.newControl("12 Main St");
      const s = ctx.newControl<string | undefined>("a");
      mount(
        <>
          <DisplayOnlyField
            field={v}
            id="shown"
            label="Address"
            startIcon={<i data-icon="d-start" />}
            endIcon={<i data-icon="d-end" />}
          />
          <SelectField
            field={s}
            id="chosen"
            label="Choice"
            options={options}
            startIcon={<i data-icon="s-start" />}
            endIcon={<i data-icon="s-end" />}
          />
        </>,
      );
      const icon = (name: string) => container.querySelector(`[data-icon="${name}"]`);
      const before = (a: Node | null, b: Node | null) =>
        !!a && !!b && !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      // The display's value as text, and the select's control: an icon on
      // each side, in document order.
      const value = [...container.querySelectorAll("*")]
        .flatMap((e) => [...e.childNodes])
        .find((n) => n.nodeType === 3 && n.textContent === "12 Main St")!;
      const select = byId("chosen")!;
      expect([
        before(icon("d-start"), value),
        before(value, icon("d-end")),
        before(icon("s-start"), select),
        before(select, icon("s-end")),
      ]).toEqual([true, true, true, true]);
    });

    it("shows a character count as part of the field, describing the input", () => {
      const c = ctx.newControl("abc");
      const d = ctx.newControl("ab");
      mount(
        <>
          <TextField field={c} id="counted" label="Counted" maxLength={10} showCount helpText="Help" />
          <TextField
            field={d}
            id="worded"
            label="Worded"
            maxLength={10}
            showCount={{ format: (n, max) => `${n} of ${max} characters` }}
          />
        </>,
      );
      const count = (id: string) => byId(`${id}-count`)?.textContent;
      expect([count("counted"), count("worded")]).toEqual(["3 / 10", "2 of 10 characters"]);
      // In the input's description, after the help.
      expect(byId("counted")!.getAttribute("aria-describedby")).toBe("counted-help counted-count");
      expect(byId("worded")!.getAttribute("aria-describedby")).toBe("worded-count");
      set(c, "abcdef");
      expect(count("counted")).toBe("6 / 10");
    });

    it("caps a text field at maxLength, and reports a longer value as an error", () => {
      const c = ctx.newControl("too long already");
      mount(<TextField field={c} id="capped" label="Capped" maxLength={5} />);
      expect(byId<HTMLInputElement>("capped")!.maxLength).toBe(5);
      act(() => ctx.update((wc) => wc.setTouched(c, true)));
      expect(text()).toContain("At most 5 characters");
      expect(validation.isValid(rc)).toBe(false);
    });

    it("draws a multi-line field the number of rows it names", () => {
      mount(<TextField field={ctx.newControl("")} id="notes" label="Notes" multiline rows={8} />);
      const area = byId<HTMLTextAreaElement>("notes")!;
      expect(area.tagName).toBe("TEXTAREA");
      expect(area.getAttribute("rows")).toBe("8");
    });

    it("lets a FormRenderers override style sections only, over the implementation's own region", () => {
      const bordered = (outer: FormRenderers): Partial<FormRenderers> => ({
        contents: (p: GroupRenderProps) => (
          <outer.contents
            {...p}
            shellStyle={p.kind === "section" ? { ...p.shellStyle, opacity: 0.66 } : p.shellStyle}
          />
        ),
      });
      mount(
        <FormRenderersOverride renderers={bordered}>
          <Section title="A section">
            <Contents>plain region</Contents>
          </Section>
        </FormRenderersOverride>,
      );
      const bordered$ = [...container.querySelectorAll('[style*="0.66"]')];
      expect(bordered$).toHaveLength(1);
      // The implementation's own region: its heading inside, the plain one
      // nested and not bordered.
      expect(bordered$[0]!.querySelector('[role="heading"]')?.textContent).toBe("A section");
      expect(bordered$[0]!.textContent).toContain("plain region");
    });

    it("draws group titles as headings, one level deeper per titled group", () => {
      mount(
        <Contents title="Outer section">
          <Contents title="Inner section">
            <TextDisplay text="x" />
          </Contents>
        </Contents>,
      );
      const headings = [...container.querySelectorAll('[role="heading"], h1, h2, h3, h4, h5, h6')].map(
        (h) => [
          h.textContent?.trim(),
          h.getAttribute("aria-level") ?? h.tagName.slice(1),
        ],
      );
      expect(headings).toEqual([
        ["Outer section", "2"],
        ["Inner section", "3"],
      ]);
    });

    it("draws a heading display at the outline's level, as a group title there would be", () => {
      mount(
        <>
          <TextDisplay text="Page title" heading />
          <Contents title="Section">
            <TextDisplay text="Card title" heading />
            <TextDisplay text="Body text" />
          </Contents>
          <InlineGroup>
            <TextDisplay text="In prose" heading />
          </InlineGroup>
        </>,
      );
      const headings = [...container.querySelectorAll('[role="heading"], h1, h2, h3, h4, h5, h6')].map(
        (h) => [h.textContent?.trim(), h.getAttribute("aria-level") ?? h.tagName.slice(1)],
      );
      // Never in prose: an inline group's text stays text.
      expect(headings).toEqual([
        ["Page title", "2"],
        ["Section", "2"],
        ["Card title", "3"],
      ]);
    });

    it("heads a disclosure's content one level below a heading in its title, as a titled group does", () => {
      mount(
        <Disclosure title={<TextDisplay text="Your vessels" heading />} defaultOpen>
          <TextDisplay text="What A Life" heading />
          <Contents title="Inner section">
            <TextDisplay text="x" />
          </Contents>
        </Disclosure>,
      );
      const headings = [...container.querySelectorAll('[role="heading"], h1, h2, h3, h4, h5, h6')].map(
        (h) => [h.textContent?.trim(), h.getAttribute("aria-level") ?? h.tagName.slice(1)],
      );
      expect(headings).toEqual([
        ["Your vessels", "2"],
        ["What A Life", "3"],
        ["Inner section", "3"],
      ]);
    });

    it("draws a group heading as its group's own title, with content before it", () => {
      mount(
        <Section>
          <TextDisplay text="Step 1 of 2" />
          <TextDisplay text="Your details" heading="group" />
          <Contents title="Postal address">
            <TextDisplay text="Is this still right?" heading />
          </Contents>
          <TextDisplay text="Before you go" heading />
        </Section>,
      );
      const headings = [...container.querySelectorAll('[role="heading"], h1, h2, h3, h4, h5, h6')].map(
        (h) => [h.textContent?.trim(), h.getAttribute("aria-level") ?? h.tagName.slice(1)],
      );
      // The page's title at the section's level, everything after one below.
      expect(headings).toEqual([
        ["Your details", "2"],
        ["Postal address", "3"],
        ["Is this still right?", "4"],
        ["Before you go", "3"],
      ]);
      // And what came before it is drawn before it.
      const at = (words: string) =>
        [...container.querySelectorAll("*")].filter((e) => e.textContent?.trim() === words).pop()!;
      expect(
        at("Step 1 of 2").compareDocumentPosition(at("Your details")) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it("unmounts a hidden field's widget", () => {
      mount(<TextField field={ctx.newControl("")} id="gone" label="Gone" hidden />);
      expect(byId("gone")).toBeNull();
    });

    it("with transitions off, takes a field and a region off screen at once", () => {
      const hide = ctx.newControl(false);
      mount(
        <Contents transitions={false}>
          <TextField field={ctx.newControl("")} id="leaves" label="Leaves" hidden={hide} />
          <Contents hidden={hide}>
            <p id="kept">Plain content</p>
          </Contents>
        </Contents>,
      );
      const kept = byId("kept");
      set(hide, true);
      // No timer has run: nothing is held for an exit transition.
      expect(byId("leaves")).toBeNull();
      // The region keeps its plain content mounted, and hides it now.
      expect(byId("kept")).toBe(kept);
      expect(onScreen(kept)).toBe(false);
    });

    it("draws each boundary as one element under a body, its shellStyle on it", () => {
      const arr = ctx.newControl(["a"]);
      const cell = { opacity: 0.77 };
      const boundaries: [string, ReactNode][] = [
        ["field", <TextField field={ctx.newControl("")} label="F" shellStyle={cell} />],
        ["display", <TextDisplay text="T" shellStyle={cell} />],
        ["group", <Contents shellStyle={cell}>x</Contents>],
        [
          "collection",
          <Elements field={arr} shellStyle={cell}>
            {() => <TextDisplay text="row" />}
          </Elements>,
        ],
      ];
      // A layout on the body sees exactly these elements: what a grid places,
      // and where a child's span has to land. The body and each boundary's
      // element are told apart by an opacity no implementation draws itself.
      for (const [kind, ui] of boundaries) {
        mount(
          <Contents transitions={false} style={{ opacity: 0.88 }}>
            {ui}
          </Contents>,
        );
        const kids = [...document.querySelector('[style*="0.88"]')!.children];
        expect([kind, kids.length, kids[0]?.getAttribute("style")?.includes("0.77")]).toEqual([
          kind,
          1,
          true,
        ]);
      }
    });

    it("draws a boundary's `style` on its own element, a display's text and an action's button", () => {
      mount(
        <>
          <TextDisplay text="Styled words" style={{ opacity: 0.55 }} />
          <Action actionId="styled" text="Styled button" style={{ opacity: 0.55 }} onClick={() => {}} />
        </>,
      );
      // Each carries the style on the element that holds its words, not only on a wrapper.
      const styled = [...container.querySelectorAll('[style*="0.55"]')];
      const holding = (words: string) =>
        styled.some((e) => e.textContent?.trim() === words);
      expect([holding("Styled words"), holding("Styled button")]).toEqual([true, true]);
    });

    it("keeps every tab mounted and validating, and the same node across a switch", () => {
      const a = ctx.newControl("x");
      const b = ctx.newControl("");
      mount(
        <Tabs
          items={[
            { key: "one", title: "First", children: <TextField field={a} id="a" /> },
            { key: "two", title: "Second", children: <TextField field={b} id="b" required /> },
          ]}
        />,
      );
      const inputB = byId("b");
      expect(inputB).not.toBeNull();
      expect(validation.isValid(rc)).toBe(false);
      const second = [...document.querySelectorAll('[role="tab"]')].find((t) =>
        t.textContent?.includes("Second"),
      )!;
      click(second);
      expect(byId("b")).toBe(inputB);
      expect(rc.getValue(b)).toBe("");
    });

    it("wires each tab to its panel, and the panel back to its tab", () => {
      mount(
        <Tabs
          items={[
            { key: "one", title: "First", children: <TextField field={ctx.newControl("")} id="a" /> },
            { key: "two", title: "Second", children: <TextField field={ctx.newControl("")} id="b" /> },
          ]}
        />,
      );
      // A strip whose library draws no panels (MUI's, Fluent's) leaves this
      // wiring to the implementation, and nothing else would notice it absent.
      const tabs = [...document.querySelectorAll('[role="tab"]')];
      expect(tabs).toHaveLength(2);
      for (const [tab, field] of [
        [tabs[0]!, "a"],
        [tabs[1]!, "b"],
      ] as const) {
        const panel = document.getElementById(tab.getAttribute("aria-controls") ?? "");
        expect([panel?.getAttribute("role"), panel?.getAttribute("aria-labelledby")]).toEqual([
          "tabpanel",
          tab.id,
        ]);
        expect(panel!.contains(byId(field))).toBe(true);
      }
    });

    it("takes a hidden tab off the strip, its panel kept mounted and no longer validating", () => {
      const hide = ctx.newControl(false);
      mount(
        <Tabs
          items={[
            { key: "one", title: "First", children: <TextField field={ctx.newControl("x")} id="a" /> },
            {
              key: "two",
              title: "Second",
              hidden: (rc) => rc.getValue(hide),
              children: (
                <>
                  <TextField field={ctx.newControl("")} id="b" required />
                  <p id="plain-two">Plain</p>
                </>
              ),
            },
          ]}
        />,
      );
      const tab = () =>
        [...document.querySelectorAll('[role="tab"]')].find((t) =>
          t.textContent?.includes("Second"),
        ) as HTMLElement | undefined;
      const plain = byId("plain-two");
      expect(onScreen(tab())).toBe(true);
      expect(validation.isValid(rc)).toBe(false);
      set(hide, true);
      expect(onScreen(tab())).toBe(false);
      expect(byId("plain-two")).toBe(plain);
      expect(validation.isValid(rc)).toBe(true);
      set(hide, false);
      expect(onScreen(tab())).toBe(true);
      expect(byId("plain-two")).toBe(plain);
    });

    /** Two tabs over fields `a` and `b`, with whatever the case adds. */
    const twoTabs = (extra: Partial<TabsProps> = {}, hide?: Control<boolean>) => (
      <Tabs
        {...extra}
        items={[
          { key: "one", title: "First", children: <TextField field={ctx.newControl("")} id="a" /> },
          {
            key: "two",
            title: "Second",
            hidden: hide && ((rc) => rc.getValue(hide)),
            children: <TextField field={ctx.newControl("")} id="b" />,
          },
        ]}
      />
    );
    const tabNamed = (words: string) =>
      [...document.querySelectorAll('[role="tab"]')].find((t) =>
        t.textContent?.includes(words),
      ) as HTMLElement | undefined;
    const selectedTab = () =>
      [...document.querySelectorAll('[role="tab"]')]
        .find((t) => t.getAttribute("aria-selected") === "true")
        ?.textContent?.trim();

    it("opens on defaultTab and keeps a bound tab in step with clicks and writes", () => {
      const tab = ctx.newControl<string | undefined>(undefined);
      mount(twoTabs({ tab, defaultTab: "two" }));
      expect([selectedTab(), rc.getValue(tab), onScreen(byId("b")), onScreen(byId("a"))]).toEqual([
        "Second",
        "two",
        true,
        false,
      ]);
      set(tab, "one");
      expect([selectedTab(), onScreen(byId("a")), onScreen(byId("b"))]).toEqual(["First", true, false]);
      click(tabNamed("Second")!);
      expect([selectedTab(), rc.getValue(tab)]).toEqual(["Second", "two"]);
    });

    it("draws tabStyle on the tabs and not the panels, and panelStyle the reverse", () => {
      mount(twoTabs({ tabStyle: { opacity: 0.61 }, panelStyle: { opacity: 0.62 } }));
      const tabs = [...document.querySelectorAll('[role="tab"]')];
      const panels = tabs.map((t) => document.getElementById(t.getAttribute("aria-controls") ?? "")!);
      expect(tabs).toHaveLength(2);
      for (const t of tabs)
        expect([!!t.closest('[style*="0.61"]'), !!t.closest('[style*="0.62"]')]).toEqual([true, false]);
      for (const p of panels)
        expect([
          !!p.closest('[style*="0.62"]'),
          !!p.closest('[style*="0.61"]') || !!p.querySelector('[style*="0.61"]'),
        ]).toEqual([true, false]);
    });

    it("keeps an inactive panel off screen whatever panelStyle says", () => {
      mount(twoTabs({ panelStyle: { flexDirection: "row", gap: 8 } }));
      expect([onScreen(byId("a")), onScreen(byId("b"))]).toEqual([true, false]);
      click(tabNamed("Second")!);
      expect([onScreen(byId("a")), onScreen(byId("b"))]).toEqual([false, true]);
    });

    it("keeps a hidden tab off the strip under tabStyle", () => {
      const hide = ctx.newControl(true);
      mount(twoTabs({ tabStyle: { flexDirection: "row", paddingHorizontal: 20, opacity: 0.61 } }, hide));
      expect([onScreen(tabNamed("First")), onScreen(tabNamed("Second"))]).toEqual([true, false]);
      set(hide, false);
      expect(onScreen(tabNamed("Second"))).toBe(true);
    });

    it("skips a hidden wizard page with Next and Back", async () => {
      const page = ctx.newControl<number | undefined>(0);
      mount(
        <Wizard
          page={page}
          items={[
            { key: "p1", title: "One", children: <TextDisplay text="page one" /> },
            {
              key: "p2",
              title: "Two",
              hidden: true,
              children: <TextField field={ctx.newControl("")} id="skipped" required />,
            },
            { key: "p3", title: "Three", children: <TextDisplay text="page three" /> },
          ]}
        />,
      );
      click(buttonNamed("Next")!);
      await flush();
      expect(rc.getValue(page)).toBe(2);
      click(buttonNamed("Back")!);
      expect(rc.getValue(page)).toBe(0);
    });

    it("keeps a closed dialog's content mounted and validating", async () => {
      const open = ctx.newControl(false);
      const inside = ctx.newControl("");
      const dismissed = vi.fn();
      mount(
        <>
          <Action actionId="openDetails" text="Open details" onClick={() => void set(open, true)} />
          <Dialog open={open} onClose={dismissed} title="Details">
            <TextField field={inside} id="inside" required />
          </Dialog>
        </>,
      );
      expect(byId("inside")).not.toBeNull();
      expect(validation.isValid(rc)).toBe(false);
      // Mounted, but out of reach: no Tab key lands in a dialog nobody can
      // see (Fluent's closed surface is only transparent and aria-hidden).
      // Checked before the first open only: after a close, MUI and Ant hide
      // the surface when their exit transition ends, which happy-dom never runs.
      expect(outOfReach(byId("inside")!)).toBe(true);
      const opener = buttonNamed("Open details")!;
      act(() => opener.focus());
      click(opener);
      const node = byId("inside");
      set(open, false);
      await flush();
      // Closed by the author's own code: not a dismissal.
      expect(dismissed).not.toHaveBeenCalled();
      if (impl.limits?.dialogMovesContent) {
        // Mounted again in place, still validating and out of reach.
        expect([!!byId("inside"), validation.isValid(rc), outOfReach(byId("inside")!)]).toEqual([
          true,
          false,
          true,
        ]);
        return;
      }
      expect(byId("inside")).toBe(node);
      // Focus goes back where it was, which no library does for a dialog it
      // did not open from its own trigger unless the implementation sees to it.
      expect(document.activeElement).toBe(opener);
    });

    it("titles a dialog with a heading that names it, and leaves out its Close when the content brings its own", async () => {
      const open = ctx.newControl(false);
      const showClose = ctx.newControl<boolean | undefined>(undefined);
      const stayed = vi.fn();
      mount(
        <Dialog open={open} onClose={() => void set(open, false)} title="Leaving" closeAction={showClose}>
          <Action actionId="stay" text="No, stay" onClick={stayed} />
        </Dialog>,
      );
      set(open, true);
      await flush();
      // A heading at the top of the dialog's own outline, and the dialog's name.
      const heading = [...document.querySelectorAll('[role="heading"], h1, h2, h3, h4, h5, h6')].find(
        (h) => h.textContent?.trim() === "Leaving",
      );
      expect(heading?.getAttribute("aria-level") ?? heading?.tagName.slice(1)).toBe("2");
      const dialog = heading!.closest('dialog, [role="dialog"]');
      const by = dialog?.getAttribute("aria-labelledby");
      expect(by ? texts(by) : dialog?.getAttribute("aria-label")).toBe("Leaving");
      // Its own Close by default; none when told the content has its own.
      expect(buttonNamed("Close")).toBeDefined();
      set(showClose, false);
      await flush();
      expect([buttonNamed("Close"), !!buttonNamed("No, stay")]).toEqual([undefined, true]);
    });

    it("refuses the wizard's Next on an invalid page, and advances on a valid one", async () => {
      const page = ctx.newControl<number | undefined>(0);
      const name = ctx.newControl("");
      mount(
        <Wizard
          page={page}
          items={[
            { key: "p1", title: "One", children: <TextField field={name} id="w" required /> },
            { key: "p2", title: "Two", children: <TextDisplay text="page two" /> },
          ]}
        />,
      );
      click(buttonNamed("Next")!);
      await flush();
      // Refused: it stays, and takes the user to what to fix.
      expect([rc.getValue(page), document.activeElement?.id]).toEqual([0, "w"]);
      set(name, "ok");
      click(buttonNamed("Next")!);
      await flush();
      expect(rc.getValue(page)).toBe(1);
    });

    it("draws only the pages of a wizard with no navigation, moved by its pages' own actions", async () => {
      const name = ctx.newControl("");
      const results: boolean[] = [];
      function Continue() {
        const wizard = useWizard();
        return (
          <Action
            actionId="continue"
            text="Continue"
            onClick={async () => void results.push(await wizard.next())}
          />
        );
      }
      function Finish() {
        const wizard = useWizard();
        return <Action actionId="finish" text="Finish" onClick={() => wizard.goTo("done")} />;
      }
      mount(
        <Wizard
          navigation="none"
          items={[
            {
              key: "who",
              title: "Who step",
              children: (
                <>
                  <TextField field={name} id="w" label="Name" required />
                  <Continue />
                </>
              ),
            },
            { key: "check", title: "Check step", children: <Finish /> },
            { key: "skipped", title: "Skipped step", children: <TextDisplay text="never" /> },
            { key: "done", title: "Done step", children: <TextDisplay text="all done" /> },
          ]}
        />,
      );
      // No strip, no Back / Next: the step titles are drawn nowhere.
      expect([buttonNamed("Next"), buttonNamed("Back"), text().includes("Who step")]).toEqual([
        undefined,
        undefined,
        false,
      ]);
      // The page's own action is the gate: refused while the page fails.
      click(buttonNamed("Continue")!);
      await flush();
      expect([results, onScreen(byId("w"))]).toEqual([[false], true]);
      set(name, "Ada");
      click(buttonNamed("Continue")!);
      await flush();
      expect([results, onScreen(buttonNamed("Finish"))]).toEqual([[false, true], true]);
      // An outcome the host decided: straight to it, unchecked.
      click(buttonNamed("Finish")!);
      await flush();
      expect(onScreen([...document.querySelectorAll("p, span, div")].find((e) => e.textContent === "all done"))).toBe(true);
    });

    it("submits a form through its submit action, and through the form element's own submit", async () => {
      const name = ctx.newControl("");
      const submitted: unknown[] = [];
      function Submitting() {
        validation = useFormValidation();
        return (
          <Form validation={validation} onSubmit={() => void submitted.push(rc.getValue(name))}>
            <TextField field={name} id="sub" label="Name" required requiredMessage="Needed" />
            <Action actionId="save" text="Save" submit look="primary" />
          </Form>
        );
      }
      act(() =>
        root.render(
          <ControlContextProvider value={ctx}>
            {(impl.wrap ?? ((t: ReactNode) => t))(
              <FormProvider renderers={impl.renderers}>
                <Submitting />
              </FormProvider>,
            )}
          </ControlContextProvider>,
        ),
      );
      const input = byId<HTMLInputElement>("sub")!;
      const form = input.closest("form");
      const save = buttonNamed("Save")!;
      if (!impl.limits?.noFormElement) {
        // A real form element around the fields, and Save its submit button —
        // what Enter in a field presses.
        expect(form).not.toBeNull();
        expect(save.type).toBe("submit");
        expect(save.form).toBe(form);
      }
      click(save);
      await flush();
      expect(submitted).toEqual([]);
      expect(text()).toContain("Needed");
      set(name, "Ada");
      click(save);
      await flush();
      expect(submitted).toEqual(["Ada"]);
      if (impl.limits?.noFormElement) return;
      act(() => {
        form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      });
      await flush();
      expect(submitted).toEqual(["Ada", "Ada"]);
    });

    it("publishes a focus target for every widget kind", () => {
      const opts = [
        { name: "Ay", value: "a" },
        { name: "Bee", value: "b" },
      ];
      const cases: [string, Control<any>, (c: Control<any>) => ReactNode][] = [
        ["text", ctx.newControl(""), (c) => <TextField field={c} label="T" />],
        ["select", ctx.newControl(undefined), (c) => <SelectField field={c} label="S" options={opts} />],
        ["radio", ctx.newControl(undefined), (c) => <RadioField field={c} label="R" options={opts} />],
        ["checkbox", ctx.newControl(false), (c) => <CheckboxField field={c} label="C" />],
        ["checklist", ctx.newControl([]), (c) => <CheckListField field={c} label="L" options={opts} />],
      ];
      mount(<>{cases.map(([k, c, ui]) => <div key={k}>{ui(c)}</div>)}</>);
      expect(
        cases.map(([k, c]) => [k, typeof (c.meta.element as { focus?: unknown } | undefined)?.focus]),
      ).toEqual(cases.map(([k]) => [k, "function"]));
    });

    it("keeps a closed disclosure's content mounted and validating, and opens it to focus a refused field", async () => {
      const where = ctx.newControl("");
      function Submitting() {
        validation = useFormValidation();
        return (
          <Form validation={validation} onSubmit={() => {}}>
            <Disclosure title="How to find this">
              <TextField field={where} id="where" label="Where" required />
            </Disclosure>
            <Action actionId="save" text="Save" submit look="primary" />
          </Form>
        );
      }
      act(() =>
        root.render(
          <ControlContextProvider value={ctx}>
            {(impl.wrap ?? ((t: ReactNode) => t))(
              <FormProvider renderers={impl.renderers}>
                <Submitting />
              </FormProvider>,
            )}
          </ControlContextProvider>,
        ),
      );
      // The toggle: the element naming it that says whether it is expanded —
      // aria-expanded, or a native <summary>, whose <details> says.
      const toggle = () =>
        [...document.querySelectorAll("summary, [aria-expanded]")].find((e) =>
          e.textContent?.includes("How to find this"),
        ) as HTMLElement;
      const expanded = () => {
        const t = toggle();
        return t.tagName === "SUMMARY"
          ? (t.parentElement as HTMLDetailsElement).open
          : t.getAttribute("aria-expanded") === "true";
      };
      // Closed: the field is there, and still refuses the form — a check
      // that only touches leaves it closed.
      expect([
        expanded(),
        !!byId("where"),
        await act(() => validation.check({ focus: false })),
        expanded(),
      ]).toEqual([false, true, false, false]);
      // The toggle opens and closes it, the field the same node throughout.
      const input = byId("where");
      click(toggle());
      expect(expanded()).toBe(true);
      click(toggle());
      expect([expanded(), byId("where")]).toEqual([false, input]);
      // A refused submit opens it, then focuses the field inside.
      click(buttonNamed("Save")!);
      await flush();
      await flush();
      expect([expanded(), document.activeElement?.id]).toEqual([true, "where"]);
    });

    // Under a panel style too: one that makes a panel a flex container is
    // drawn inline, and must neither show an inactive panel nor keep the
    // revealed one hidden (Ant's pane motion, the hidden attribute).
    for (const [named, panelStyle] of [
      ["", undefined],
      [", under a panel style", { flexDirection: "row", gap: 8 } as const],
    ] as const)
    it(`switches to the tab holding the first field in error before focusing it${named}`, async () => {
      const second = ctx.newControl("");
      function Submitting() {
        validation = useFormValidation();
        return (
          <Form validation={validation} onSubmit={() => {}}>
            <Tabs
              panelStyle={panelStyle}
              items={[
                { key: "one", title: "First", children: <TextField field={ctx.newControl("x")} id="t1" label="One" /> },
                { key: "two", title: "Second", children: <TextField field={second} id="t2" label="Two" required /> },
              ]}
            />
            <Action actionId="save" text="Save" submit look="primary" />
          </Form>
        );
      }
      act(() =>
        root.render(
          <ControlContextProvider value={ctx}>
            {(impl.wrap ?? ((t: ReactNode) => t))(
              <FormProvider renderers={impl.renderers}>
                <Submitting />
              </FormProvider>,
            )}
          </ControlContextProvider>,
        ),
      );
      // Focus has to land on a field that is on screen: the switch first.
      const seen: boolean[] = [];
      byId("t2")!.addEventListener("focus", () => seen.push(onScreen(byId("t2"))));
      click(buttonNamed("Save")!);
      await flush();
      await flush();
      const selected = [...document.querySelectorAll('[role="tab"]')].find(
        (t) => t.getAttribute("aria-selected") === "true",
      );
      expect([selected?.textContent?.includes("Second"), document.activeElement?.id, seen]).toEqual([
        true,
        "t2",
        [true],
      ]);
    });

    it("focuses the first field in error, in document order, when a submit is refused", async () => {
      const showTop = ctx.newControl(false);
      const top = ctx.newControl("");
      const first = ctx.newControl("");
      const second = ctx.newControl("");
      function Submitting() {
        validation = useFormValidation();
        return (
          <Form validation={validation} onSubmit={() => {}}>
            {/* Revealed after the others mounted, so it registers last. */}
            <TextField field={top} id="top" label="Top" required hidden={(r) => !r.getValue(showTop)} />
            <TextField field={ctx.newControl("")} id="optional" label="Optional" />
            <TextField field={first} id="first" label="First" required />
            <TextField field={second} id="second" label="Second" required />
            <Action actionId="save" text="Save" submit look="primary" />
          </Form>
        );
      }
      act(() =>
        root.render(
          <ControlContextProvider value={ctx}>
            {(impl.wrap ?? ((t: ReactNode) => t))(
              <FormProvider renderers={impl.renderers}>
                <Submitting />
              </FormProvider>,
            )}
          </ControlContextProvider>,
        ),
      );
      click(buttonNamed("Save")!);
      await flush();
      expect(document.activeElement?.id).toBe("first");
      set(first, "ok");
      set(showTop, true);
      click(buttonNamed("Save")!);
      await flush();
      expect(document.activeElement?.id).toBe("top");
    });

    it("focuses a refused field once a global action's lock lifts, not while it is locked", async () => {
      const where = ctx.newControl("");
      function Submitting() {
        validation = useFormValidation();
        return (
          <Form validation={validation} onSubmit={() => {}}>
            <TextField field={where} id="where" label="Where" required />
            <Action actionId="save" text="Save" submit disableType="global" look="primary" />
          </Form>
        );
      }
      act(() =>
        root.render(
          <ControlContextProvider value={ctx}>
            {(impl.wrap ?? ((t: ReactNode) => t))(
              <FormProvider renderers={impl.renderers}>
                <Submitting />
              </FormProvider>,
            )}
          </ControlContextProvider>,
        ),
      );
      // Whether the input could take the user's typing when focus arrived:
      // a disabled field takes no focus, and a locked React Native input is
      // not editable (react-native-web draws that as readonly).
      const input = byId("where") as HTMLInputElement;
      const seen: boolean[] = [];
      input.addEventListener("focus", () =>
        seen.push(!input.disabled && !input.readOnly && input.getAttribute("aria-disabled") !== "true"),
      );
      click(buttonNamed("Save")!);
      await flush();
      await flush();
      expect([document.activeElement?.id, seen]).toEqual(["where", [true]]);
    });

    it("draws a look the theme names, and the base look with one warning for a name it does not", () => {
      // Unique per run: the warning is once per name, for the whole process.
      const unknown = "unnamed" + Math.random().toString(36).slice(2);
      const clicked = vi.fn();
      const ui = (
        <>
          <TextDisplay text="Base words" />
          <TextDisplay text="Lead words" look="lead" />
          <TextDisplay text="Unknown words" look={unknown} />
          <Contents title="Base region">
            <TextDisplay text="in base" />
          </Contents>
          <Contents title="Card region" look="card">
            <TextDisplay text="in card" />
          </Contents>
          <Contents title="Unknown region" look={unknown}>
            <TextDisplay text="in unknown" />
          </Contents>
          <Disclosure title={<span>Base fold</span>}>
            <TextDisplay text="in base fold" />
          </Disclosure>
          <Disclosure title={<span>Card fold</span>} look="card">
            <TextDisplay text="in card fold" />
          </Disclosure>
          <Disclosure title={<span>Unknown fold</span>} look={unknown}>
            <TextDisplay text="in unknown fold" />
          </Disclosure>
          <Action actionId="plain" text="Base button" />
          <Action actionId="quietly" text="Quiet button" look="quiet" />
          <Action actionId="unnamed" text="Unknown button" look={unknown} onClick={clicked} />
          <ImageDisplay source="https://example.test/a.png" alt="Base image" width={40} height={40} />
          <ImageDisplay source="https://example.test/a.png" alt="Rounded image" width={40} height={40} look="rounded" />
          <ImageDisplay source="https://example.test/a.png" alt="Unknown image" width={40} height={40} look={unknown} />
          <IconDisplay icon="i" accessibleName="Base icon" />
          <IconDisplay icon="i" accessibleName="Large icon" look="large" />
          <IconDisplay icon="i" accessibleName="Unknown icon" look={unknown} />
        </>
      );
      mount(impl.looks(ui));
      // What is drawn around some words: every element's class and style,
      // from the innermost holding exactly them out to the form. A look is
      // whatever the implementation styles with; only a difference counts.
      const look = (words: string) => {
        const holders = [...container.querySelectorAll("*")].filter(
          (e) => e.textContent?.trim() === words,
        );
        const chain: string[] = [];
        for (let e: Element | null = holders.pop()!; e && e !== container; e = e.parentElement)
          chain.push(`${e.getAttribute("class") ?? ""}|${e.getAttribute("style") ?? ""}`);
        return chain.join(" / ");
      };
      // An image has no words: found by its name, out to the form likewise.
      const image = (name: string) => {
        const chain: string[] = [];
        for (
          let e: Element | null = container.querySelector(`[alt="${name}"], [aria-label="${name}"]`);
          e && e !== container;
          e = e.parentElement
        )
          chain.push(`${e.getAttribute("class") ?? ""}|${(e.getAttribute("style") ?? "").replace(/aspect-ratio[^;]*;?/, "")}`);
        return chain.join(" / ");
      };
      expect([
        look("Lead words") !== look("Base words"),
        look("Card region") !== look("Base region"),
        look("Card fold") !== look("Base fold"),
        look("Unknown fold") === look("Base fold"),
        look("Quiet button") !== look("Base button"),
        look("Unknown words") === look("Base words"),
        look("Unknown region") === look("Base region"),
        look("Unknown button") === look("Base button"),
        image("Rounded image") !== image("Base image"),
        image("Unknown image") === image("Base image"),
        image("Large icon") !== image("Base icon"),
        image("Unknown icon") === image("Base icon"),
      ]).toEqual([true, true, true, true, true, true, true, true, true, true, true, true]);
      // One warning per kind, naming the look — and none again on the
      // next render.
      const warnings = logged.splice(0);
      expect(
        ["text", "group", "disclosure", "action", "image", "icon"].map(
          (kind) => warnings.filter((w) => w.includes(`${kind} look "${unknown}"`)).length,
        ),
      ).toEqual([1, 1, 1, 1, 1, 1]);
      expect(warnings).toHaveLength(6);
      mount(impl.looks(ui));
      click(buttonNamed("Unknown button")!);
      expect([logged.splice(0), clicked.mock.calls.length]).toEqual([[], 1]);
    });

    it.skipIf(impl.limits?.classLooks)(
      "draws a look given as classes on the web, the implementation's own look of a name winning whole",
      () => {
        // Classes reach any DOM: a look an app writes once as classes (the
        // html theme's, or the form's own here) is drawn by every web
        // implementation, and a library's own look is an override, not a
        // requirement. `card`, `lead` and `quiet` are the implementation's own
        // (`impl.looks`), so their classes here are never drawn.
        const classes: ClassLooks = {
          wide: { shell: "x-wide-shell", control: "x-wide-body", label: "x-wide-title" },
          hint: { text: "x-hint" },
          compact: {
            shell: "x-compact-shell",
            label: "x-compact-label",
            control: "x-compact-control",
            text: "x-compact-text",
          },
          soft: { control: "x-soft", text: "x-soft-text" },
          card: { shell: "x-not-drawn", control: "x-not-drawn" },
          lead: { text: "x-not-drawn" },
          quiet: { control: "x-not-drawn" },
        };
        const name = ctx.newControl("");
        mount(
          impl.looks(
            <FormLooksProvider looks={classes}>
              <Contents title="Wide region" look="wide">
                <TextDisplay text="in wide" />
              </Contents>
              <TextDisplay text="Hint words" look="hint" />
              <TextField id="compactName" label="Compact name" field={name} look="compact" />
              <Action actionId="soft" text="Soft button" look="soft" />
              <Contents title="Card region" look="card">
                <TextDisplay text="Lead words" look="lead" />
              </Contents>
              <Action actionId="quiet" text="Quiet button" look="quiet" />
            </FormLooksProvider>,
          ),
        );
        const holding = (cls: string, words: string) =>
          [...container.querySelectorAll(`.${cls}`)].some((e) => e.textContent?.includes(words));
        const input = byId<HTMLInputElement>("compactName")!;
        const at = (cls: string) =>
          !!input.closest(`.${cls}`) || !!input.parentElement?.querySelector(`.${cls}`);
        expect({
          wideShell: holding("x-wide-shell", "in wide"),
          wideBody: holding("x-wide-body", "in wide") && !holding("x-wide-body", "Wide region"),
          wideTitle: holding("x-wide-title", "Wide region"),
          hint: holding("x-hint", "Hint words"),
          compactShell: holding("x-compact-shell", "Compact name") && !!input.closest(".x-compact-shell"),
          compactLabel: holding("x-compact-label", "Compact name"),
          compactControl: at("x-compact-control"),
          compactText: at("x-compact-text"),
          soft: !!buttonNamed("Soft button")?.closest(".x-soft") ||
            !!buttonNamed("Soft button")?.querySelector(".x-soft"),
          softText: holding("x-soft-text", "Soft button"),
          own: container.querySelectorAll(".x-not-drawn").length,
        }).toEqual({
          wideShell: true,
          wideBody: true,
          wideTitle: true,
          hint: true,
          compactShell: true,
          compactLabel: true,
          compactControl: true,
          compactText: true,
          soft: true,
          softText: true,
          own: 0,
        });
      },
    );

    it("draws rich text in a label, a help text and a display, naming and describing by its words", () => {
      mount(
        <>
          <TextField
            field={ctx.newControl("")}
            id="rich"
            label={<RichText html="Is <b>UBER</b> over 1m<sup>3</sup>?" />}
            helpText={<RichText html={'See <a href="https://example.test/guide" target="_blank">the guide</a>'} />}
          />
          <TextDisplay
            text={<RichText html={'<i>Card</i>:<br><img src="https://example.test/card.png" alt="Licence card" width="260" height="160">'} />}
          />
        </>,
      );
      // A superscript drawn as its Unicode character names the same.
      expect(read().map((r) => ({ ...r, name: r.name.replace("\u00b3", "3") }))).toEqual([
        { name: "Is UBER over 1m3?", description: "See the guide", invalid: false, required: false },
      ]);
      // Emphasis and the superscript each an element of their own.
      const holder = (words: string) =>
        [...container.querySelectorAll("*")].filter((e) => e.textContent === words).pop();
      // A platform with no raised baseline may draw the superscript as its
      // Unicode character, still an element of its own.
      expect([!!holder("UBER"), !!(holder("3") ?? holder("\u00b3")), !!holder("Card")]).toEqual([
        true,
        true,
        true,
      ]);
      // A real link, going where the markup said.
      const link = holder("the guide")!.closest("a");
      expect(link?.getAttribute("href")).toBe("https://example.test/guide");
      // The image, named by its alt.
      expect(container.querySelector('[alt="Licence card"], [aria-label="Licence card"]')).not.toBeNull();
    });

    it("draws an image named by its alt, a decorative one unnamed, and a hidden one off screen", async () => {
      const hide = ctx.newControl(false);
      mount(
        <>
          <ImageDisplay source="https://example.test/boat.png" alt="A boat at its mooring" width={320} height={200} fit="cover" />
          <ImageDisplay source="https://example.test/rule.png" alt="" width={320} height={4} />
          <ImageDisplay source="https://example.test/logo.png" alt="MAST" width={80} height={40} hidden={hide} />
        </>,
      );
      // The source reaches the platform's element: an <img>'s src, or a
      // background React Native's web half draws it with.
      const drawing = (url: string) =>
        [...container.querySelectorAll("*")].find(
          (e) => e.getAttribute("src") === url || (e.getAttribute("style") ?? "").includes(url),
        );
      const named = (name: string) => container.querySelector(`[alt="${name}"], [aria-label="${name}"]`);
      expect([!!named("A boat at its mooring"), !!drawing("https://example.test/boat.png")]).toEqual([
        true,
        true,
      ]);
      // Decoration: drawn, and out of the accessibility tree.
      const rule = drawing("https://example.test/rule.png")!;
      expect(
        rule.getAttribute("alt") === "" || !!rule.closest('[aria-hidden="true"]'),
      ).toBe(true);
      expect(onScreen(named("MAST"))).toBe(true);
      set(hide, true);
      // Gone once the implementation's exit transition has run.
      await flush(250);
      expect(onScreen(named("MAST"))).toBe(false);
    });

    it("names an icon by its accessibleName, and hides one without a name as decoration", () => {
      mount(
        <>
          <IconDisplay icon={<span data-glyph="named">*</span>} accessibleName="Star" />
          <IconDisplay icon={<span data-glyph="decoration">*</span>} />
        </>,
      );
      const glyph = (which: string) => container.querySelector(`[data-glyph="${which}"]`)!;
      expect(glyph("named").closest('[role="img"]')?.getAttribute("aria-label")).toBe("Star");
      expect(glyph("named").closest('[aria-hidden="true"]')).toBeNull();
      // Decoration: drawn, and out of the accessibility tree rather than an unnamed image.
      expect(glyph("decoration").closest('[role="img"]')).toBeNull();
      expect(glyph("decoration").closest('[aria-hidden="true"]')).not.toBeNull();
    });

    it("runs an action, and locks it while an async handler is busy", async () => {
      let finish!: () => void;
      const clicked = vi.fn(() => new Promise<void>((r) => (finish = r)));
      mount(<Action actionId="save" text="Save" look="primary" onClick={clicked} />);
      click(buttonNamed("Save")!);
      expect(clicked).toHaveBeenCalledOnce();
      expect(buttonNamed("Save")?.disabled ?? true).toBe(true);
      // Named by its text while busy: a spinner is not part of the name (Ant's
      // own loading icon made it "loading Save").
      expect(nameFromContent(buttonNamed("Save")!)).toBe("Save");
      await act(async () => finish());
      await flush();
      expect(buttonNamed("Save")!.disabled).toBe(false);
      expect(nameFromContent(buttonNamed("Save")!)).toBe("Save");
    });

    it("names an action by its accessibleName where given, else by its text, with the icon alone too", () => {
      mount(
        <>
          <Action actionId="delete" text="Delete" accessibleName="Delete GML up to 26m" />
          <Action actionId="delete" text="Delete" accessibleName="Delete GML over 26m" />
          <Action actionId="save" text="Save" />
          <Action actionId="print" text="Print" icon={<span aria-hidden>P</span>} iconPlacement="replace" />
          <Action
            actionId="clear"
            text="Clear"
            icon={<span aria-hidden>X</span>}
            iconPlacement="replace"
            accessibleName="Clear the search"
          />
          <Action actionId="open" look="group" accessibleName="Open my profile">
            <TextDisplay text="My profile" />
          </Action>
        </>,
      );
      const pressables = [...container.querySelectorAll("button, [role='button']")].filter(
        (e) => !e.parentElement?.closest("button, [role='button']"),
      );
      // What a screen reader announces for each, and what is on screen.
      expect(pressables.map((e) => nameFromContent(e))).toEqual([
        "Delete GML up to 26m",
        "Delete GML over 26m",
        "Save",
        "Print",
        "Clear the search",
        "Open my profile",
      ]);
      // On screen, the text alone; with the icon alone, not even that.
      const shown = pressables.map((e) => e.textContent ?? "");
      expect([shown[0], shown[1], shown[2], shown[5]].map((t) => t.trim())).toEqual([
        "Delete",
        "Delete",
        "Save",
        "My profile",
      ]);
      expect([shown[3]!.includes("Print"), shown[4]!.includes("Clear")]).toEqual([false, false]);
    });

    it("says whether what an action toggles is showing, following the data, and nothing when it toggles nothing", async () => {
      const shown = ctx.newControl(false);
      mount(
        <>
          <Action actionId="map" text="Show on map" expanded={(rc) => rc.getValue(shown)} />
          <Action actionId="save" text="Save" />
        </>,
      );
      const pressables = [...container.querySelectorAll("button, [role='button']")].filter(
        (e) => !e.parentElement?.closest("button, [role='button']"),
      );
      const expanded = () => pressables.map((e) => e.getAttribute("aria-expanded"));
      expect(expanded()).toEqual(["false", null]);
      set(shown, true);
      await flush(0);
      expect(expanded()).toEqual(["true", null]);
    });

    it("draws a group action as a pressable wrapper around its children, not as a button", () => {
      const clicked = vi.fn();
      mount(
        <Action actionId="open" look="group" onClick={clicked}>
          <TextDisplay text="My profile" />
        </Action>,
      );
      const pressable = [...container.querySelectorAll("button, [role='button']")].find((e) =>
        e.textContent?.includes("My profile"),
      ) as HTMLElement;
      expect(pressable).toBeTruthy();
      click(pressable);
      expect(clicked).toHaveBeenCalledOnce();
    });

    it("draws a collection's rows, and one element's edit re-renders into its row", () => {
      const pets = ctx.newControl([{ name: "Rex" }, { name: "Tiddles" }]);
      mount(
        <Elements field={pets}>
          {(p, i) => <TextField field={p.fields.name} id={`pet${i}`} />}
        </Elements>,
      );
      expect(byId<HTMLInputElement>("pet1")!.value).toBe("Tiddles");
      type(byId<HTMLInputElement>("pet0")!, "Max");
      expect(rc.getValue(pets)[0].name).toBe("Max");
    });

    it("draws a feed: its rows, more as asked for, its empty state and end, each batch announced", async () => {
      const pets = ctx.newControl<{ name: string }[]>([]);
      const hasMore = ctx.newControl(false);
      let asked = 0;
      let arrive: () => void = () => {};
      mount(
        <Feed
          field={pets}
          hasMore={(r) => r.getValue(hasMore)}
          onLoadMore={() => {
            asked++;
            return new Promise<void>((done) => {
              arrive = () => {
                ctx.update((wc) => {
                  wc.setValue(pets, [...rc.getValue(pets), { name: "Tiddles" }]);
                  wc.setValue(hasMore, false);
                });
                done();
              };
            });
          }}
          empty="No pets yet"
          end="That's every pet"
        >
          {(p) => <TextDisplay text={(r) => r.getValue(p.fields.name)} />}
        </Feed>,
      );
      expect(text()).toContain("No pets yet");
      set(pets, [{ name: "Rex" }]);
      set(hasMore, true);
      expect([text().includes("Rex"), text().includes("No pets yet"), text().includes("That's every pet")]).toEqual([
        true,
        false,
        false,
      ]);
      if (impl.limits?.feedScrollsItself) {
        set(hasMore, false);
        expect(text()).toContain("That's every pet");
        return;
      }
      // The action for anyone who cannot scroll the end into view.
      click(buttonNamed("Load more")!);
      expect(asked).toBe(1);
      const live = () =>
        [...document.querySelectorAll('[role="status"], [aria-live="polite"]')].map((e) => e.textContent).join(" ");
      expect(live()).toContain("Loading more");
      await act(async () => arrive());
      await flush();
      expect(text()).toContain("Tiddles");
      expect(live()).toContain("1 more loaded");
      // No more: no action, and the end of the list.
      expect(buttonNamed("Load more")).toBeUndefined();
      expect(text()).toContain("That's every pet");
    });

    it("announces a display as an alert or a status, and only when asked", () => {
      mount(
        <>
          <TextDisplay text="Submission refused" tone="error" announce />
          <TextDisplay text="Saved" tone="success" announce />
          <TextDisplay text="301 / 300 characters" tone="error" />
        </>,
      );
      const roleOf = (t: string) =>
        [...container.querySelectorAll('[role="alert"], [role="status"]')]
          .filter((e) => e.textContent?.includes(t))
          .map((e) => e.getAttribute("role"));
      expect(roleOf("Submission refused")).toEqual(["alert"]);
      expect(roleOf("Saved")).toEqual(["status"]);
      // A toned value the user is typing into is not read out on every key.
      expect(roleOf("301 / 300")).toEqual([]);
    });

    it("keeps an announced display's live region mounted while it is hidden or empty", () => {
      const error = ctx.newControl<string | undefined>(undefined);
      const note = ctx.newControl("");
      mount(
        <>
          <TextDisplay
            hidden={(r) => !r.getValue(error)}
            text={error}
            tone="error"
            announce
          />
          <TextDisplay text={note} announce />
        </>,
      );
      const alert = document.querySelector('[role="alert"]')!;
      const status = document.querySelector('[role="status"]')!;
      // Present but empty: nothing drawn, nothing to read.
      expect(alert).not.toBeNull();
      expect(alert.textContent).toBe("");
      expect(alert.childNodes).toHaveLength(0);
      expect(status.textContent).toBe("");
      expect(status.childNodes).toHaveLength(0);
      // Shown: the content arrives in the region already in the page.
      set(error, "Submission refused");
      set(note, "Saved");
      expect(document.querySelector('[role="alert"]')).toBe(alert);
      expect(alert.textContent).toContain("Submission refused");
      expect(document.querySelector('[role="status"]')).toBe(status);
      expect(status.textContent).toContain("Saved");
      // And hidden again, the same region, emptied.
      set(error, undefined);
      expect(document.querySelector('[role="alert"]')).toBe(alert);
      expect(alert.textContent).toBe("");
    });

    it("draws a picked field with the browser's input, its value in the mode's form, or a host's control in its place", () => {
      if (impl.limits?.pickersFromTheme) return;
      const when = ctx.newControl("2024-03-05T00:30:00.000Z");
      const at = ctx.newControl("10:30:00");
      mount(
        <>
          <TextField field={when} id="when" label="When" inputType="datetime" />
          <TextField field={at} id="at" label="At" inputType="time" />
        </>,
      );
      // The browser's own inputs: a date-time with no zone (local), a time without seconds.
      const w = byId<HTMLInputElement>("when")!;
      const t = byId<HTMLInputElement>("at")!;
      expect([w.type, t.type, t.value]).toEqual(["datetime-local", "time", "10:30"]);
      const local = new Date("2024-03-05T00:30:00.000Z");
      expect(w.value).toBe(
        `${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, "0")}-${String(local.getDate()).padStart(2, "0")}T${String(local.getHours()).padStart(2, "0")}:30`,
      );
      type(t, "11:45");
      expect(rc.getValue(at)).toBe("11:45:00");
      act(() => root.render(null));
      // A host's control in the frame's place: told the mode and value, writing one back, named by the label.
      const told: string[] = [];
      const Picker = (p: DateInputProps) => {
        told.push(`${p.mode} ${p.value}`);
        return <input id={p.id} aria-describedby={p["aria-describedby"]} readOnly value={p.value} onClick={() => p.onChange("2025-01-02")} />;
      };
      const day = ctx.newControl("2024-03-05");
      mount(
        <DateInputProvider control={Picker}>
          <TextField field={day} id="day" label="Day" helpText="Your birthday" inputType="date" />
        </DateInputProvider>,
      );
      expect(told.at(-1)).toBe("date 2024-03-05");
      expect(read().map((r) => [r.name, r.description])).toEqual([["Day", "Your birthday"]]);
      click(byId("day")!);
      expect(rc.getValue(day)).toBe("2025-01-02");
    });

    it("draws text and html displays", () => {
      mount(
        <>
          <TextDisplay text="plain words" />
          <HtmlDisplay html="<b>bold words</b>" />
        </>,
      );
      expect(text()).toContain("plain words");
      if (impl.limits?.htmlAsText) {
        expect([text().includes("bold words"), text().includes("<b>")]).toEqual([true, false]);
        return;
      }
      expect(document.querySelector("b")?.textContent).toBe("bold words");
    });

    it("hosts a third-party field in its own shell", () => {
      const rating = ctx.newControl<number | undefined>(undefined);
      mount(<Stars field={rating} label="Rate us" maxStars={3} />);
      expect(text()).toContain("Rate us");
      click(buttonNamed("2 of 3")!);
      expect(rc.getValue(rating)).toBe(2);
    });

    it("hosts a third-party collection, its buttons drawn by the implementation", () => {
      const pets = ctx.newControl([{ name: "Rex" }]);
      mount(
        <PetCards field={pets} label="Pets" maxLength={3}>
          {(p, i) => <TextField field={p.fields.name} id={`card${i}`} />}
        </PetCards>,
      );
      click(buttonNamed("Add card")!);
      expect(rc.getValue(pets)).toHaveLength(2);
      click(buttonNamed("Remove")!);
      expect(rc.getValue(pets)).toHaveLength(1);
    });

    it("renders the JSON fixture form", async () => {
      const data = ctx.newControl<Record<string, unknown>>({
        firstName: "Ada",
        pets: [{ name: "Rex" }],
        address: { street: "", city: "" },
        status: "active",
        hasPets: true,
      });
      mount(
        <JsonForm
          controls={demoControls}
          schema={demoSchema}
          data={data}
          actionHandler={() => () => {}}
          displays={{ greeting: () => <TextDisplay text="host greeting" /> }}
        />,
      );
      await flush();
      // What the fixture's class slots became: looks of the form's own, which a
      // platform that cannot draw classes reports once per name.
      if (impl.limits?.classLooks)
        logged.splice(0, logged.length, ...logged.filter((m) => !/class looks/.test(m)));
      expect(text()).toContain("Pet 1 of 1");
      expect(text()).toContain("host greeting");
    });
  });
}
