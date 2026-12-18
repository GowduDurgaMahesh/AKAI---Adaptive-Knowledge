async function draw(layout) {
  const { brand, labels, revision, accent } = layout;
  if (
    !/^[a-f0-9-]{36}$/.test(revision) ||
    !["teal", "indigo"].includes(accent) ||
    !Array.isArray(labels) ||
    labels.length !== 3 ||
    [brand, ...labels].some(
      (s) => typeof s !== "string" || !s.trim() || s.length > 26,
    )
  )
    throw Error("Invalid layout");
  for (const style of ["Regular", "Semi Bold", "Bold"])
    await figma.loadFontAsync({ family: "Inter", style });
  const ink = "142E48",
    teal = accent === "teal" ? "006D66" : "464BB3",
    sub = "52677C",
    bg = "F3F6F9",
    white = "FFFFFF",
    pale = accent === "teal" ? "DEF3EF" : "EBEBFF";
  const paint = (h) => [
    {
      type: "SOLID",
      color: {
        r: parseInt(h.slice(0, 2), 16) / 255,
        g: parseInt(h.slice(2, 4), 16) / 255,
        b: parseInt(h.slice(4), 16) / 255,
      },
    },
  ];
  function box(parent, name, x, y, w, h, fill, r = 0, component = false) {
    const f = component ? figma.createComponent() : figma.createFrame();
    parent.appendChild(f);
    f.name = name;
    f.resize(w, h);
    f.x = x;
    f.y = y;
    f.fills = paint(fill);
    f.cornerRadius = r;
    return f;
  }
  function txt(parent, value, x, y, size, color = ink, style = "Regular") {
    const t = figma.createText();
    parent.appendChild(t);
    t.name = value;
    t.fontName = { family: "Inter", style };
    t.fontSize = size;
    t.characters = value;
    t.fills = paint(color);
    t.x = x;
    t.y = y;
    return t;
  }
  const last = figma.currentPage.children.reduce(
    (max, n) => Math.max(max, n.x + n.width + 100),
    0,
  );
  const root = figma.currentPage;
  const desktop = [],
    phone = [];
  const entries = layout.inventory
    ? [
        ["Canvas tote", "CT-104", "42"],
        ["Copper bottle", "CB-308", "8"],
        ["Desk notebook", "DN-072", "63"],
        ["Oak tray", "OT-115", "18"],
      ]
    : [
        ["Launch plan", "LP-104", "42"],
        ["Client review", "CR-308", "8"],
        ["Design notes", "DN-072", "63"],
        ["Team requests", "TR-115", "18"],
      ];
  const links = [];
  for (const mobile of [false, true]) {
    const frames = mobile ? phone : desktop;
    for (let i = 0; i < 3; i++) {
      const w = mobile ? 390 : 1040,
        pad = mobile ? 20 : 48,
        avail = w - 2 * pad;
      const frame = box(
        root,
        "AKAI " +
          revision +
          " / " +
          (mobile ? "Phone" : "Desktop") +
          " / " +
          (i + 1),
        last + 40 + i * (w + 48),
        mobile ? 888 : 40,
        w,
        812,
        bg,
        16,
      );
      frames.push(frame);
      const bar = box(frame, "Navigation", 0, 0, w, 76, ink);
      const logo = txt(bar, brand, pad, 23, 22, white, "Bold");
      if (logo.width > w - pad * 2 - 64) logo.fontSize = 14;
      if (!mobile)
        txt(bar, "Workspace    /    " + labels[0], 370, 29, 14, "D8E6F2");
      const avatar = box(bar, "Profile", w - pad - 36, 20, 36, 36, pale, 18);
      txt(avatar, "AK", 9, 10, 12, teal, "Bold");
      const back = txt(
        frame,
        i ? "←  " + labels[0] : "WORKSPACE   /   OVERVIEW",
        pad,
        108,
        12,
        teal,
        "Semi Bold",
      );
      if (i) links.push([back, frames, 0]);
      const title = txt(
        frame,
        labels[i],
        pad,
        142,
        mobile ? 28 : 36,
        ink,
        "Bold",
      );
      if (title.width > avail) title.fontSize = 18;
      if (i === 0) {
        const metrics = layout.inventory
          ? ["Products", "Units", "Low stock"]
          : ["Records", "Units", "Low count"];
        for (let k = 0; k < 3; k++) {
          const cw = (avail - 24) / 3;
          const tile = box(
            frame,
            metrics[k],
            pad + k * (cw + 12),
            214,
            cw,
            108,
            k ? white : teal,
            12,
          );
          txt(
            tile,
            metrics[k],
            mobile ? 12 : 20,
            18,
            mobile ? 12 : 14,
            k ? sub : white,
            "Semi Bold",
          );
          txt(
            tile,
            ["4", "131", "1"][k],
            mobile ? 12 : 20,
            46,
            30,
            k ? ink : white,
            "Bold",
          );
        }
        txt(frame, "All records", pad, 359, 18, ink, "Semi Bold");
        txt(frame, "4 results", w - pad - 64, 362, 13, sub);
        for (let j = 0; j < 4; j++) {
          const row = box(
            frame,
            "Record " + (j + 1),
            pad,
            404 + j * 84,
            avail,
            78,
            white,
            10,
          );
          const tag = box(row, "Code", 14, 17, 44, 44, pale, 10);
          txt(tag, entries[j][1].slice(0, 2), 12, 14, 13, teal, "Bold");
          txt(row, entries[j][0], 72, 16, 15, ink, "Semi Bold");
          txt(row, entries[j][1], 72, 42, 12, sub);
          if (!mobile)
            txt(
              row,
              j === 1 ? "Low count" : "Available",
              avail - 360,
              28,
              14,
              j === 1 ? "934B09" : teal,
              "Semi Bold",
            );
          txt(row, entries[j][2], avail - 76, 27, 16, ink, "Bold");
          txt(row, "→", avail - 36, 24, 20, teal);
          links.push([row, frames, 1]);
        }
      } else {
        const card = box(
          frame,
          "Record panel",
          pad,
          216,
          avail,
          410,
          white,
          16,
        );
        txt(card, entries[0][1], 24, 26, 13, teal, "Bold");
        txt(card, entries[0][0], 24, 59, 24, ink, "Bold");
        for (let k = 0; k < 2; k++) {
          txt(
            card,
            k ? "Quantity" : "Record name",
            24,
            128 + k * 98,
            13,
            sub,
            "Semi Bold",
          );
          const field = box(
            card,
            k ? "Quantity" : "Name",
            24,
            151 + k * 98,
            avail - 48,
            52,
            bg,
            8,
          );
          txt(field, k ? "42" : entries[0][0], 16, 16, 16);
        }
        const btn = box(
          card,
          "Action",
          24,
          334,
          avail - 48,
          52,
          teal,
          10,
          true,
        );
        const label = txt(
          btn,
          i === 1 ? "Edit record" : "Save changes",
          0,
          16,
          16,
          white,
          "Semi Bold",
        );
        label.x = (btn.width - label.width) / 2;
        links.push([btn, frames, i === 1 ? 2 : 1]);
      }
    }
  }
  for (const [node, frames, n] of links)
    await node.setReactionsAsync([
      {
        trigger: { type: "ON_CLICK" },
        actions: [
          {
            type: "NODE",
            destinationId: frames[n].id,
            navigation: "NAVIGATE",
            transition: null,
            preserveScrollPosition: false,
          },
        ],
      },
    ]);
  figma.currentPage.selection = desktop.concat(phone);
  figma.viewport.scrollAndZoomIntoView(desktop.concat(phone));
  return desktop.concat(phone).map((f) => f.id);
}

figma.showUI(__html__, { width: 380, height: 420 });
let drawing = false;
figma.ui.onmessage = async (msg) => {
  if (drawing || msg.action !== "create") return;
  drawing = true;
  try {
    const ids = await draw(msg.layout);
    figma.ui.postMessage({ ids });
  } catch {
    figma.ui.postMessage({
      error: "Check the layout and file permissions before retrying.",
    });
  } finally {
    drawing = false;
  }
};
