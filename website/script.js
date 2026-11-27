(() => {
  const header = document.querySelector(".site-header");
  if (!header) return;

  const setOffset = () => {
    document.documentElement.style.setProperty(
      "--header-h",
      `${header.offsetHeight}px`
    );
  };

  setOffset();
  window.addEventListener("resize", setOffset);

  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener("click", (event) => {
      const id = link.getAttribute("href");
      if (!id || id === "#") return;
      const target = document.querySelector(id);
      if (!target) return;
      event.preventDefault();
      const top =
        target.getBoundingClientRect().top +
        window.scrollY -
        header.offsetHeight -
        8;
      window.scrollTo({ top, behavior: "smooth" });
      history.pushState(null, "", id);
    });
  });
})();
