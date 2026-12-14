import { beforeEach, describe, expect, it } from "vitest";
import { act, useState, type ReactNode } from "react";
import {
  FieldDefaults,
  fieldRenderer,
  Form,
  FormProvider,
  useFieldShell,
  type ErrorToneRule,
  type FieldDefaultsProps,
  type FieldRenderProps,
  type FieldShellProps,
} from "../src/index";
import { setupDom } from "./harness";
import { mounts, testRenderers } from "./testRenderers";

const dom = setupDom();
beforeEach(() => mounts.clear());

/** The shell: shows the orientation it was handed. */
function ProbeShell(p: FieldShellProps) {
  return (
    <div
      data-shell={p.id}
      data-orientation={p.orientation ?? "default"}
      data-error-placement={p.errorPlacement ?? "default"}
    >
      {p.children}
    </div>
  );
}

/** A widget drawing its shell as a built-in of that kind does. */
function widget(name: string, shell: Partial<FieldShellProps> = {}) {
  function W(p: FieldRenderProps<unknown>) {
    const Shell = useFieldShell();
    return (
      <Shell id={p.id} widget={name} label={p.label} errorPlacement={p.errorPlacement} {...shell}>
        <input id={p.id} />
      </Shell>
    );
  }
  W.displayName = name;
  return fieldRenderer<unknown>(W);
}

const Text = widget("textfield", { surface: "frame" });
const Select = widget("select", { surface: "frame" });
const Shown = widget("displayOnly");
const Check = widget("checkbox", { labelPosition: "after" });
const CheckBefore = widget("checkbox", { orientation: "horizontal" });
const Radio = widget("radio", { labelAs: "legend" });
const CheckList = widget("checkList", { labelAs: "legend" });
const Mine = widget("mine");
const MineNever = widget("mineNever", { besideLabel: false });
const MineLegendBeside = widget("mineLegend", { labelAs: "legend", besideLabel: true });

function mount(ui: ReactNode) {
  dom.mount(
    <FormProvider renderers={{ ...testRenderers, fieldShell: ProbeShell }}>
      <Form>{ui}</Form>
    </FormProvider>,
  );
}
const placement = (id: string) =>
  dom.container.querySelector(`[data-shell="${id}"]`)?.getAttribute("data-error-placement");
const orientation = (id: string) =>
  dom.container.querySelector(`[data-shell="${id}"]`)?.getAttribute("data-orientation");

function all(prefix = "") {
  const c = () => dom.ctx.newControl<unknown>(undefined);
  return (
    <>
      <Text id={`${prefix}text`} field={c()} label="Text" />
      <Select id={`${prefix}select`} field={c()} label="Select" />
      <Shown id={`${prefix}shown`} field={c()} label="Shown" />
      <Check id={`${prefix}check`} field={c()} label="Check" />
      <CheckBefore id={`${prefix}checkBefore`} field={c()} label="Check" />
      <Radio id={`${prefix}radio`} field={c()} label="Radio" />
      <CheckList id={`${prefix}checkList`} field={c()} label="List" />
      <Mine id={`${prefix}mine`} field={c()} label="Mine" />
      <MineNever id={`${prefix}mineNever`} field={c()} label="Never" />
      <MineLegendBeside id={`${prefix}mineLegend`} field={c()} label="Legend" />
    </>
  );
}

describe("FieldDefaults", () => {
  it("changes nothing without a provider: the implementation's own shell, no layer added", () => {
    let seen: unknown;
    const Peek = fieldRenderer<unknown>(function Peek() {
      seen = useFieldShell();
      return null;
    });
    mount(
      <>
        {all()}
        <Peek field={dom.ctx.newControl<unknown>(undefined)} />
      </>,
    );
    expect(seen).toBe(ProbeShell);
    expect(orientation("text")).toBe("default");
    expect(orientation("radio")).toBe("default");
    expect(orientation("checkBefore")).toBe("horizontal");
  });

  it("puts a label beside its control only on widgets that can take one", () => {
    mount(<FieldDefaults orientation="horizontal">{all()}</FieldDefaults>);
    expect(orientation("text")).toBe("horizontal");
    expect(orientation("select")).toBe("horizontal");
    expect(orientation("shown")).toBe("horizontal");
    // A widget the library has never heard of follows it too.
    expect(orientation("mine")).toBe("horizontal");
    // A trailing label, and a legend over a group of choices, stay above.
    expect(orientation("check")).toBe("default");
    expect(orientation("radio")).toBe("default");
    expect(orientation("checkList")).toBe("default");
    // The widget's own declaration over the derived rule, both ways.
    expect(orientation("mineNever")).toBe("default");
    expect(orientation("mineLegend")).toBe("horizontal");
    // The widget's own layout wins.
    expect(orientation("checkBefore")).toBe("horizontal");
  });

  it("applies a per-widget orientation over the default, whatever the widget declares", () => {
    mount(
      <FieldDefaults orientation="horizontal" widgets={{ select: "vertical", radio: "horizontal" }}>
        {all()}
      </FieldDefaults>,
    );
    expect(orientation("text")).toBe("horizontal");
    expect(orientation("select")).toBe("vertical");
    expect(orientation("radio")).toBe("horizontal");
    expect(orientation("checkList")).toBe("default");
  });

  it("lets a field's own orientation win over the provider, but not over its widget's", () => {
    const c = () => dom.ctx.newControl<unknown>(undefined);
    mount(
      <FieldDefaults orientation="horizontal" widgets={{ select: "horizontal" }}>
        <Text id="text" field={c()} orientation="vertical" />
        <Select id="select" field={c()} orientation={() => "vertical"} />
        <Radio id="radio" field={c()} orientation="horizontal" />
        <CheckBefore id="checkBefore" field={c()} orientation="vertical" />
      </FieldDefaults>,
    );
    expect(orientation("text")).toBe("vertical");
    expect(orientation("select")).toBe("vertical");
    expect(orientation("radio")).toBe("horizontal");
    expect(orientation("checkBefore")).toBe("horizontal");
  });

  it("applies a field's own orientation without any provider", () => {
    mount(<Text id="text" field={dom.ctx.newControl<unknown>(undefined)} orientation="horizontal" />);
    expect(orientation("text")).toBe("horizontal");
  });

  it("nests: an inner provider overrides the outer for its own region, widgets merged", () => {
    mount(
      <FieldDefaults orientation="horizontal" widgets={{ radio: "horizontal" }}>
        {all("outer-")}
        <FieldDefaults orientation="vertical" widgets={{ select: "horizontal" }}>
          {all("inner-")}
        </FieldDefaults>
      </FieldDefaults>,
    );
    expect(orientation("outer-text")).toBe("horizontal");
    expect(orientation("outer-select")).toBe("horizontal");
    expect(orientation("inner-text")).toBe("vertical");
    expect(orientation("inner-select")).toBe("horizontal");
    expect(orientation("inner-radio")).toBe("horizontal");
    // Unset inside: the outer provider's.
    dom.mount(<></>);
    mount(
      <FieldDefaults orientation="horizontal">
        <FieldDefaults widgets={{ radio: "horizontal" }}>{all()}</FieldDefaults>
      </FieldDefaults>,
    );
    expect(orientation("text")).toBe("horizontal");
    expect(orientation("radio")).toBe("horizontal");
  });

  it("re-renders the shells when the provider moves, without remounting the widgets", () => {
    let flip!: () => void;
    function Toggle({ children }: { children: ReactNode }) {
      const [o, setO] = useState<FieldDefaultsProps["orientation"]>("horizontal");
      flip = () => setO((x) => (x === "horizontal" ? "vertical" : "horizontal"));
      return <FieldDefaults orientation={o}>{children}</FieldDefaults>;
    }
    mount(
      <Toggle>
        <Text id="text" field={dom.ctx.newControl<unknown>(undefined)} />
      </Toggle>,
    );
    const input = dom.container.querySelector("#text");
    expect(orientation("text")).toBe("horizontal");
    act(() => flip());
    expect(orientation("text")).toBe("vertical");
    expect(dom.container.querySelector("#text")).toBe(input);
  });

  describe("errorPlacement", () => {
    const c = () => dom.ctx.newControl<unknown>(undefined);

    it("hands the shell nothing without a provider or a field's own", () => {
      mount(<Text id="text" field={c()} />);
      expect(placement("text")).toBe("default");
    });

    it("applies the provider's to every widget below", () => {
      mount(<FieldDefaults errorPlacement="tooltip">{all()}</FieldDefaults>);
      for (const id of ["text", "select", "radio", "check", "checkList", "mine"])
        expect([id, placement(id)]).toEqual([id, "tooltip"]);
    });

    it("lets a field's own win over the provider, and applies it with no provider", () => {
      mount(
        <>
          <FieldDefaults errorPlacement="tooltip">
            <Text id="below" field={c()} errorPlacement="below" />
            <Select id="derived" field={c()} errorPlacement={() => "below"} />
            <Text id="inherits" field={c()} errorPlacement={undefined} />
          </FieldDefaults>
          <Text id="alone" field={c()} errorPlacement="tooltip" />
        </>,
      );
      expect(placement("below")).toBe("below");
      expect(placement("derived")).toBe("below");
      expect(placement("inherits")).toBe("tooltip");
      expect(placement("alone")).toBe("tooltip");
    });

    it("nests: an inner provider overrides the outer, and inherits it when unset", () => {
      mount(
        <FieldDefaults errorPlacement="tooltip" orientation="horizontal">
          <Text id="outer" field={c()} />
          <FieldDefaults errorPlacement="below">
            <Text id="inner" field={c()} />
          </FieldDefaults>
          <FieldDefaults orientation="vertical">
            <Text id="unset" field={c()} />
          </FieldDefaults>
        </FieldDefaults>,
      );
      expect(placement("outer")).toBe("tooltip");
      expect(placement("inner")).toBe("below");
      expect([placement("unset"), orientation("unset")]).toEqual(["tooltip", "vertical"]);
    });

    it("re-renders the shells when the provider moves, without remounting the widgets", () => {
      let flip!: () => void;
      function Toggle({ children }: { children: ReactNode }) {
        const [e, setE] = useState<FieldDefaultsProps["errorPlacement"]>("tooltip");
        flip = () => setE((x) => (x === "tooltip" ? "below" : "tooltip"));
        return <FieldDefaults errorPlacement={e}>{children}</FieldDefaults>;
      }
      mount(
        <Toggle>
          <Text id="text" field={c()} />
        </Toggle>,
      );
      const input = dom.container.querySelector("#text");
      expect(placement("text")).toBe("tooltip");
      act(() => flip());
      expect(placement("text")).toBe("below");
      expect(dom.container.querySelector("#text")).toBe(input);
    });
  });

  describe("errorTone", () => {
    /** A widget showing the error and the tone it was handed. */
    const Toned = fieldRenderer<unknown>((p: FieldRenderProps<unknown>) => (
      <div data-toned={p.id} data-tone={p.errorTone ?? "none"}>
        {p.error}
      </div>
    ));
    const tone = (id: string) =>
      dom.container.querySelector(`[data-toned="${id}"]`)?.getAttribute("data-tone");
    const fail = (c: ReturnType<typeof dom.ctx.newControl<unknown>>, key: string, msg: string | null) =>
      act(() =>
        dom.ctx.update((wc) => {
          wc.setError(c, key, msg);
          wc.setTouched(c, true);
        }),
      );
    // The app's rule: a warning when every error on the control is under `warning`.
    const warningKey: ErrorToneRule = (c, rc) => {
      const keys = Object.keys(rc.getErrors(c));
      return keys.length && keys.every((k) => k === "warning") ? "warning" : undefined;
    };

    it("is unset with no error, and an error with nothing supplied", () => {
      const c = dom.ctx.newControl<unknown>(undefined);
      mount(<Toned id="f" field={c} />);
      expect(tone("f")).toBe("none");
      fail(c, "default", "Wrong");
      expect(tone("f")).toBe("error");
    });

    it("asks the provider's rule, which follows the control's errors", () => {
      const c = dom.ctx.newControl<unknown>(undefined);
      let asked = 0;
      const rule: ErrorToneRule = (ctl, rc) => (asked++, warningKey(ctl, rc));
      mount(
        <FieldDefaults errorTone={rule}>
          <Toned id="f" field={c} />
        </FieldDefaults>,
      );
      expect([tone("f"), asked]).toEqual(["none", 0]);
      fail(c, "warning", "Longer than its segment");
      expect(tone("f")).toBe("warning");
      fail(c, "default", "Required");
      expect(tone("f")).toBe("error");
      fail(c, "default", null);
      expect(tone("f")).toBe("warning");
      fail(c, "warning", null);
      expect(tone("f")).toBe("none");
    });

    it("lets a field's own win over the provider's rule, static or derived; undefined defers", () => {
      const a = dom.ctx.newControl<unknown>(undefined);
      const b = dom.ctx.newControl<unknown>(undefined);
      const d = dom.ctx.newControl<unknown>(undefined);
      const e = dom.ctx.newControl<unknown>(undefined);
      mount(
        <>
          <FieldDefaults errorTone={() => "warning"}>
            <Toned id="own" field={a} errorTone="error" />
            <Toned id="derived" field={b} errorTone={() => "error"} />
            <Toned id="defers" field={d} errorTone={undefined} />
          </FieldDefaults>
          <Toned id="alone" field={e} errorTone="warning" />
        </>,
      );
      for (const c of [a, b, d, e]) fail(c, "default", "Bad");
      expect(tone("own")).toBe("error");
      expect(tone("derived")).toBe("error");
      expect(tone("defers")).toBe("warning");
      expect(tone("alone")).toBe("warning");
    });

    it("nests: an inner provider's rule replaces the outer's, and inherits it when unset", () => {
      const a = dom.ctx.newControl<unknown>(undefined);
      const b = dom.ctx.newControl<unknown>(undefined);
      const c = dom.ctx.newControl<unknown>(undefined);
      mount(
        <FieldDefaults errorTone={() => "warning"}>
          <Toned id="outer" field={a} />
          <FieldDefaults errorTone={() => "error"}>
            <Toned id="inner" field={b} />
          </FieldDefaults>
          <FieldDefaults errorPlacement="tooltip">
            <Toned id="unset" field={c} />
          </FieldDefaults>
        </FieldDefaults>,
      );
      for (const x of [a, b, c]) fail(x, "default", "Bad");
      expect([tone("outer"), tone("inner"), tone("unset")]).toEqual(["warning", "error", "warning"]);
    });
  });
});
