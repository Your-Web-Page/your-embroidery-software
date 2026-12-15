// Optimise and what it may change: a HeroUI ButtonGroup split button in the top bar.

import { ChevronDown } from "@gravity-ui/icons";
import { Button, ButtonGroup, Dropdown, Header, Label, Separator } from "@heroui/react";
import { SewOrder } from "../icons/stitch";
import { optimizeOrder } from "../lib/actions";
import { optimizeSteps, optimizesNothing } from "../lib/prefs";
import { useStore } from "../store";
import type { OptimizeSteps } from "../types";
import { OBJECT_STEPS, ORDER_STEPS, SCOPE_STEPS, type OptimizeStep } from "../lib/optimizeSteps";

export function OptimizeButton() {
  const prefs = useStore((s) => s.prefs);
  const selected = useStore((s) => s.selection.length);
  const fabric = useStore((s) => s.doc.fabric);
  const steps = optimizeSteps(prefs, fabric);
  const none = optimizesNothing(steps);

  const selectedKeys = new Set(
    [...ORDER_STEPS, ...OBJECT_STEPS, ...SCOPE_STEPS].filter((st) => steps[st.id]).map((st) => st.id),
  );
  const disabledKeys = new Set<string>();
  if (!selected) disabledKeys.add(SCOPE_STEPS[1].id);
  if (none) disabledKeys.add("run");

  const toggle = (id: keyof OptimizeSteps) =>
    useStore.getState().setPrefs({ optimize: { ...prefs.optimize, [id]: !steps[id] } });

  const renderStep = (st: OptimizeStep, hintOverride?: string) => (
    <Dropdown.Item key={st.id} id={st.id} textValue={st.label} data-tip={hintOverride ?? st.hint}>
      <Dropdown.ItemIndicator />
      <Label>{st.label}</Label>
    </Dropdown.Item>
  );

  return (
    <ButtonGroup variant="ghost" size="sm">
      <Button
        onPress={optimizeOrder}
        data-tip="Reorder the sewing for fewer colour changes, jumps and trims — pick the steps from the arrow beside it; overlapping objects keep their stacking"
      >
        <SewOrder width={14} height={14} /> Optimise
      </Button>
      <ButtonGroup.Separator />
      <Dropdown>
        <Button isIconOnly aria-label="What Optimise may change" data-tip="Choose what Optimise may change">
          <ChevronDown width={13} height={13} />
        </Button>
        <Dropdown.Popover placement="bottom end">
          <Dropdown.Menu
            aria-label="What Optimise may change"
            selectionMode="multiple"
            selectedKeys={selectedKeys}
            disabledKeys={disabledKeys}
            onAction={(key) => {
              const id = String(key);
              if (id === "run") {
                optimizeOrder();
                return;
              }
              toggle(id as keyof OptimizeSteps);
            }}
          >
            <Dropdown.Section>
              <Header>Order</Header>
              {ORDER_STEPS.map((st) => renderStep(st))}
            </Dropdown.Section>
            <Dropdown.Section>
              <Header>Objects</Header>
              {OBJECT_STEPS.map((st) => renderStep(st))}
            </Dropdown.Section>
            <Separator />
            <Dropdown.Section>
              {renderStep(SCOPE_STEPS[0])}
              {renderStep(
                {
                  ...SCOPE_STEPS[1],
                  label: selected ? `Only the selection (${selected})` : SCOPE_STEPS[1].label,
                },
                selected ? SCOPE_STEPS[1].hint : "Select objects on the canvas first to reorder only them",
              )}
            </Dropdown.Section>
            <Separator />
            <Dropdown.Item
              id="run"
              textValue="Optimise now"
              data-tip={none ? "Tick at least one step above to optimise" : "Reorder the design now with the ticked steps"}
            >
              <SewOrder width={14} height={14} />
              <Label>Optimise now</Label>
            </Dropdown.Item>
          </Dropdown.Menu>
          <p className="border-t border-separator px-3 py-2 text-xs text-muted">
            Overlapping objects always keep their stacking, whatever is ticked.
          </p>
        </Dropdown.Popover>
      </Dropdown>
    </ButtonGroup>
  );
}
