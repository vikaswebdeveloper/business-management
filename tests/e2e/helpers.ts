import { expect, type Locator, type Page } from "@playwright/test";

/** Opens a styled dropdown (retrying until the list shows) and picks an option. */
export async function choose(page: Page, trigger: Locator, option: string | RegExp) {
  const list = page.getByRole("listbox");
  for (let i = 0; i < 5; i++) {
    await trigger.click();
    if (await list.waitFor({ state: "visible", timeout: 1500 }).then(() => true, () => false)) break;
  }
  await page.getByRole("option", { name: option }).first().click();
  await expect(list).toBeHidden();
}

export function kpi(page: Page, label: string): Locator {
  return page.locator(`[data-kpi="${label}"] [data-kpi-value]`).first();
}

export function rupees(text: string | null): number {
  return Number((text ?? "").replace(/[^\d.-]/g, ""));
}

export const STAFF_STATE = "tests/e2e/.auth/staff.json";
export const OWNER_STATE = "tests/e2e/.auth/owner.json";

/** Opens a record card (it starts collapsed) if it is not open yet. */
export async function openCard(card: Locator) {
  const btn = card.locator("button[aria-expanded]").first();
  if ((await btn.getAttribute("aria-expanded")) !== "true") await btn.click();
  await expect(btn).toHaveAttribute("aria-expanded", "true");
}
