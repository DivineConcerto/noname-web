import { describe, expect, it } from "vitest";
import { createVirtualElement, VirtualElement } from "./index.js";

describe("VirtualElement headless DOM", () => {
  it("maintains exact pile ordering with appendChild, insertBefore, and remove", () => {
    const cardPile = createVirtualElement("div", "cardPile");
    const c1 = createVirtualElement("div", "card");
    const c2 = createVirtualElement("div", "card");
    const c3 = createVirtualElement("div", "card");
    c1.dataset.cardId = "c1";
    c2.dataset.cardId = "c2";
    c3.dataset.cardId = "c3";

    cardPile.appendChild(c1);
    cardPile.appendChild(c2);
    cardPile.insertBefore(c3, c1);

    expect(cardPile.childNodes).toEqual([c3, c1, c2]);
    expect(cardPile.firstChild).toBe(c3);
    expect(cardPile.lastChild).toBe(c2);
    expect(c1.previousSibling).toBe(c3);
    expect(c1.nextSibling).toBe(c2);

    // Moving an existing child to another parent detaches it from old parent
    const discardPile = createVirtualElement("div", "discardPile");
    discardPile.appendChild(c1);
    expect(cardPile.childNodes).toEqual([c3, c2]);
    expect(discardPile.childNodes).toEqual([c1]);
    expect(c1.parentNode).toBe(discardPile);

    // remove() detaches from parent
    c3.remove();
    expect(cardPile.childNodes).toEqual([c2]);
    expect(c3.parentNode).toBeNull();
  });

  it("handles classList, dataset, style, and querySelector", () => {
    const arena = new VirtualElement("div");
    arena.id = "arena";
    arena.dataset.layout = "nova";
    arena.dataset.number = "5";

    expect(arena.getAttribute("data-layout")).toBe("nova");
    expect(arena.dataset.layout).toBe("nova");

    const p1 = createVirtualElement("div", "player");
    p1.classList.add("linked", "turnedover");
    p1.classList.remove("turnedover");
    p1.style.setProperty("--w", "120px");
    p1.style.display = "flex";
    arena.appendChild(p1);

    expect(p1.classList.contains("player")).toBe(true);
    expect(p1.classList.contains("linked")).toBe(true);
    expect(p1.classList.contains("turnedover")).toBe(false);
    expect(p1.style.getPropertyValue("--w")).toBe("120px");
    expect(p1.style.display).toBe("flex");

    expect(arena.querySelector(".player.linked")).toBe(p1);
    expect(arena.querySelectorAll("div.player")).toEqual([p1]);
    expect(arena.matches('#arena[data-layout="nova"]')).toBe(true);
  });
});
