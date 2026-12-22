let serial = 0;
function mapBody(view, stats, focus, targets = [], compact = false) {
  const uid = "atlas" + ++serial,
    x0 = view === "front" ? 0 : 724;
  const colors = [
    "#b5b9bf",
    "#e0a579",
    "#d2dbe6",
    "#efc968",
    "#80d6cb",
    "#9fcffd",
    "#e4dff8",
    "#d9b8ff",
    "#ffab83",
    "#dbff95",
  ];
  let defs = "",
    paths = "";
  function paint(part, id, clip = "") {
    const rank = stats[id],
      active = focus === id,
      hit = targets.includes(id),
      strength = (rank?.level || 0) / 9;
    let fill = active
      ? "#c4f28a"
      : hit
        ? "#aaca86"
        : rank
          ? colors[rank.level]
          : "#666b72";
    const [x, y, x2, y2] = part.b,
      cx = (x + x2) / 2,
      cy = (y + y2) / 2;
    const g = uid + "p" + ++serial,
      side = part.dir === "left" ? -1 : 1;
    let j = 0;
    const d = part.d.replace(/-?\d*\.?\d+/g, (t) => {
      const v = Number(t),
        horizontal = j++ % 2 === 0,
        center = horizontal ? cx : cy,
        width = horizontal ? x2 - x : y2 - y;
      const scale = horizontal
        ? [
            "biceps",
            "triceps",
            "forearms",
            "sidedelts",
            "calves",
            "quads",
          ].includes(id)
          ? 0.27
          : 0.11
        : 0.085;
      const factor =
        1 +
        (strength - 0.47) *
          scale *
          (0.8 + 0.25 * Math.cos(((v - center) / width) * 3));
      return (
        " " +
        round(
          center +
            (v - center) * factor +
            (horizontal && ["lats", "sidedelts", "quads", "calves"].includes(id)
              ? side * strength * 5
              : 0),
        ) +
        " "
      );
    });
    defs +=
      '<radialGradient id="' +
      g +
      '" cx="38%" cy="30%" r="83%"><stop stop-color="' +
      fill +
      '"/><stop offset=".62" stop-color="' +
      fill +
      '" stop-opacity=".77"/><stop offset="1" stop-color="' +
      fill +
      '" stop-opacity="' +
      (0.56 - 0.18 * strength) +
      '"/></radialGradient>';
    const action =
      rank && !compact
        ? ' class="zone" role="button" tabindex="0" aria-label="' +
          groupName(id) +
          '" onclick="inspect(\'' +
          id +
          "','" +
          view +
          "')\" onkeydown=\"if(event.key==='Enter')this.onclick()\""
        : "";
    paths +=
      "<path " +
      action +
      ' d="' +
      d +
      '" fill="url(#' +
      g +
      ')" stroke="' +
      (active ? "#e6ffd0" : "#111316") +
      '" stroke-width="' +
      (active ? 3 : 1.5) +
      '" ' +
      clip +
      "><title>" +
      groupName(id) +
      (rank ? " · " + rank.name : "") +
      "</title></path>";
  }
  for (const part of bodies[view]) {
    const { id, dir } = part;
    if (id === "chest" || id === "frontdelts" || id === "reardelts") {
      let left = dir === "left",
        split =
          id === "chest"
            ? "M200 290H520V385Q362 325 200 385Z"
            : left
              ? "M0 240H" + (x0 + 260) + "L" + (x0 + 192) + " 444H0Z"
              : "M1500 240H" + (x0 + 464) + "L" + (x0 + 532) + " 444H1500Z";
      let name = uid + serial;
      defs +=
        '<clipPath id="' +
        name +
        '"><path d="' +
        split +
        '"/></clipPath><clipPath id="' +
        name +
        'b"><path clip-rule="evenodd" d="M0 0H1600V1500H0Z ' +
        split +
        '"/></clipPath>';
      paint(
        part,
        id === "chest" ? "upperchest" : "sidedelts",
        'clip-path="url(#' + name + ')"',
      );
      paint(part, id, 'clip-path="url(#' + name + 'b)"');
    } else paint(part, id);
  }
  return (
    '<svg class="figure" role="group" aria-label="' +
    view +
    ' muscle map" viewBox="' +
    (x0 + 22) +
    ' 70 680 1300"><defs>' +
    defs +
    "</defs>" +
    paths +
    "</svg>"
  );
}
