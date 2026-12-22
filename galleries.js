(() => {
  "use strict";

  const node = (tag, className = "", text) => {
    const item = document.createElement(tag);
    if (className) item.className = className;
    if (text !== undefined) item.textContent = text;
    return item;
  };
  const picture = (source, alt = "") => {
    const img = node("img");
    img.src = source;
    img.alt = alt;
    img.decoding = "async";
    return img;
  };
  const button = (label, action, cls, accessibleName) => {
    const result = node("button", cls, label);
    result.type = "button";
    if (accessibleName) result.setAttribute("aria-label", accessibleName);
    result.addEventListener("click", action);
    return result;
  };
  const safeLink = (label, url, className = "") => {
    const link = node("a", className, label);
    try {
      const parsed = new URL(url);
      if (["https:", "http:"].includes(parsed.protocol)) {
        link.href = parsed.href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
      }
    } catch {
      return node("span", className, label);
    }
    return link;
  };
  function ensureFocus(el) {
    el.focus({preventScroll: true});
  }
  // Keep arrow keys available while the dialog's Return control has focus.
  function paperKeys(root, signal, change) {
    (root.closest("dialog") || root).addEventListener("keydown", event => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
          event.target.closest(".gx-tabs, input, textarea, [contenteditable]")) return;
      const direction = {ArrowLeft:-1, ArrowRight:1, Home:-Infinity, End:Infinity}[event.key];
      if (typeof direction !== "number") return;
      event.preventDefault();
      change(direction);
    }, {signal});
  }

  function mountContact(root, contact, signal) {
    root.classList.add("gx-contact");
    if (contact.resumeImage && contact.links?.[0]?.url) {
      root.classList.add("gx-resume-view");
      const frame = safeLink("", contact.links[0].url, "gx-resume-sheet");
      frame.setAttribute("aria-label", "\u6253\u5f00\u539f\u7248\u4e2d\u6587\u7b80\u5386 PDF");
      const image = picture(contact.resumeImage, "\u5f20\u535a\u6df1\u4e2d\u6587\u7b80\u5386");
      image.draggable = false;
      frame.append(image);
      root.append(frame);
      return;
    }
    const card = node("div","gx-postcard");
    const side = node("div","gx-postcard-side");
    const actions = node("div","gx-postcard-actions");
    let back = false;
    const flip = button("翻到背面  ↻",() => show(!back),"gx-flip");
    actions.append(flip);
    card.append(side);
    root.append(card,actions);
    const front = node("div","gx-postcard-front");
    const photo = picture(contact.image, contact.imageAlt);
    photo.draggable = false;
    const line = node("div","gx-postcard-caption");
    line.append(node("strong","",contact.title),node("small","",contact.caption));
    front.append(photo,line);
    const address = node("div","gx-postcard-back");
    const stamp = node("div","gx-postage");
    stamp.setAttribute("aria-hidden","true");
    stamp.append(picture(contact.image));
    const greeting = node("div","gx-address-title");
    greeting.append(node("span","gx-mono","POST CARD"), node("h3","","联系创作者"));
    const contactList = node("div","gx-addresses");
    if (contact.email) {
      const mail = node("a","",contact.email);
      mail.href = "mailto:" + encodeURIComponent(contact.email).replace(/%40/g,"@");
      contactList.append(mail);
    }
    (contact.links || []).forEach(record => contactList.append(safeLink(record.title,record.url)));
    if (!contactList.childElementCount) contactList.append(node("p","","联系方式尚未公开。"));
    address.append(stamp,greeting,contactList);
    side.append(front,address);
    function show(value) {
      back = value;
      const hidden = back ? front : address;
      if (hidden.contains(document.activeElement)) ensureFocus(flip);
      front.inert = back;
      address.inert = !back;
      front.setAttribute("aria-hidden",String(back));
      address.setAttribute("aria-hidden",String(!back));
      card.classList.toggle("gx-address-side",back);
      flip.textContent = back ? "翻回正面  ↻" : "翻到背面  ↻";
    }
    card.addEventListener("click",e => {
      if (e.target.closest("a") || !window.getSelection()?.isCollapsed) return;
      show(!back);
    });
    paperKeys(root,signal,step => show(step > 0));
    show(false);
  }

  window.mountGallery = function mountGallery(kind, container) {
    const data = window.STUDIO_CONTENT;
    const root = node("div","gx");
    const controller = new AbortController();
    let cleanup;
    container.replaceChildren(root);
    if (kind === "films" && data?.films?.length) cleanup = window.mountFilmArchive(root,data.films);
    else if (kind === "notes") cleanup = window.mountJournal(root, data.films, controller.signal);
    else if (kind === "contact" && data?.contact) mountContact(root,data.contact,controller.signal);
    else root.append(node("p","gx-empty","内容整理中。"));
    return () => {
      controller.abort();
      if (cleanup) cleanup();
      root.remove();
    };
  };
})();

