"use strict";
(() => {
  // src/theme.ts
  var root = document.documentElement;
  var light = matchMedia("(prefers-color-scheme: light)");
  function apply() {
    const appearance = localStorage.theme;
    const preference = ["light", "dark"].includes(appearance) ? appearance : "system";
    const collection = ["studio", "future"].includes(localStorage.collection) ? localStorage.collection : "signature";
    root.dataset.mode = preference === "system" ? light.matches ? "light" : "dark" : preference;
    root.dataset.collection = collection;
    const menu = document.querySelector("#theme");
    if (menu) menu.value = preference;
    for (const radio of document.querySelectorAll(
      "input[name=collection]"
    ))
      radio.checked = radio.value === collection;
    window.dispatchEvent(new Event("palettechange"));
  }
  apply();
  window.addEventListener("storage", (event) => {
    if (!event.key || ["theme", "collection"].includes(event.key)) apply();
  });
  light.addEventListener("change", apply);
  document.addEventListener("DOMContentLoaded", () => {
    apply();
    requestAnimationFrame(
      () => requestAnimationFrame(() => root.classList.add("ready"))
    );
  });
  document.addEventListener("change", (event) => {
    const input = event.target;
    if (input.id === "theme") localStorage.theme = input.value;
    else if (input.name === "collection") localStorage.collection = input.value;
    else return;
    apply();
  });
})();
