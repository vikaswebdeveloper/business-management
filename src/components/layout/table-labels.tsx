"use client";

import { useEffect } from "react";

/** Copies each table's header texts into data-label on matching cells (used by the phone card layout). */
export function TableLabels() {
  useEffect(() => {
    let raf = 0;
    function apply() {
      raf = 0;
      document.querySelectorAll<HTMLTableElement>("table[data-slot='table']").forEach((table) => {
        const heads = table.querySelectorAll("thead tr:last-child th");
        const labels: string[] = [];
        heads.forEach((th) => {
          const span = Number((th as HTMLTableCellElement).colSpan) || 1;
          const text = (th.textContent ?? "").trim();
          for (let i = 0; i < span; i++) labels.push(text);
        });
        if (!labels.length) return;
        table.querySelectorAll("tbody tr, tfoot tr").forEach((tr) => {
          let col = 0;
          tr.querySelectorAll(":scope > td").forEach((td) => {
            const cell = td as HTMLTableCellElement;
            const span = cell.colSpan || 1;
            const label = span === 1 ? labels[col] : "";
            if (label) {
              if (cell.getAttribute("data-label") !== label) cell.setAttribute("data-label", label);
            } else if (cell.hasAttribute("data-label")) cell.removeAttribute("data-label");
            col += span;
          });
        });
      });
    }
    function schedule() {
      if (!raf) raf = requestAnimationFrame(apply);
    }
    schedule();
    const obs = new MutationObserver(schedule);
    obs.observe(document.body, { childList: true, subtree: true });
    return () => {
      obs.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  return null;
}
