if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      target.classList.toggle("in-view", isIntersecting);
    }
  });

  for (const element of document.querySelectorAll("[data-motion]")) {
    element.classList.add("has-motion");
    observer.observe(element);
  }
}
