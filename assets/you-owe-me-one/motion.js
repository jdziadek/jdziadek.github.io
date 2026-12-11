if (
  "IntersectionObserver" in window &&
  !matchMedia("(prefers-reduced-motion: reduce)").matches
) {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("ruch");
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.6 },
  );

  document
    .querySelectorAll(".pietro")
    .forEach((section) => observer.observe(section));
}
