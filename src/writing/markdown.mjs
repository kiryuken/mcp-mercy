const chapterHeading = /^(?:bab|chapter)\s+(?:i|1)(?=$|[\s:—–.-])/iu;
const anyChapterHeading = /^(?:bab|chapter)\s+(?:[ivxlcdm]+|\d+)(?=$|[\s:—–.-])/iu;
const referenceHeading = /^(?:daftar (?:pustaka|rujukan)|referensi|references|bibliografi)$/iu;
const problemsHeading = /^identifikasi (?:masalah|permasalahan)(?: penelitian)?$/iu;
const questionsHeading =
  /^(?:pertanyaan(?:-pertanyaan)? penelitian|research questions?|rumusan masalah(?: penelitian)?)$/iu;

export function textOf(node) {
  if (node.type === "html" || node.type === "code") return "";
  return (
    node.value ??
    node.children?.map(textOf).join(["root", "listItem"].includes(node.type) ? " " : "") ??
    ""
  );
}

export function chapterFrom(blocks) {
  const start = blocks.findIndex(
    (node) => node.type === "heading" && chapterHeading.test(textOf(node)),
  );
  if (start === -1) {
    const hasAnotherChapter = blocks.some(
      (node) => node.type === "heading" && anyChapterHeading.test(textOf(node)),
    );
    return { blocks: hasAnotherChapter ? [] : blocks };
  }
  const heading = blocks[start];
  const end = blocks.findIndex(
    (node, index) =>
      index > start &&
      node.type === "heading" &&
      (node.depth <= heading.depth || anyChapterHeading.test(textOf(node))),
  );
  return { heading, blocks: blocks.slice(start + 1, end === -1 ? undefined : end) };
}

function headingLabel(node) {
  return textOf(node)
    .replace(/^\d+(?:\.\d+)*[.)]?\s+/u, "")
    .trim();
}

export function sectionList(blocks, type) {
  const pattern = type === "problems" ? problemsHeading : questionsHeading;
  const headings = blocks.filter(
    (node) => node.type === "heading" && pattern.test(headingLabel(node)),
  );
  if (headings.length !== 1) return undefined;

  const [heading] = headings;
  const start = blocks.indexOf(heading);
  const end = blocks.findIndex(
    (node, index) => index > start && node.type === "heading" && node.depth <= heading.depth,
  );
  const section = blocks.slice(start + 1, end === -1 ? undefined : end);
  const lists = section.filter((node) => node.type === "list");
  if (lists.length !== 1 || section.some((node) => node.type === "heading")) return undefined;

  const items = lists[0].children.map((item) =>
    item.children
      .filter((node) => node.type === "paragraph")
      .map(textOf)
      .join(" ")
      .trim(),
  );
  if (items.some((text) => !text)) return undefined;
  if (
    /^rumusan masalah/iu.test(headingLabel(heading)) &&
    !items.every((text) => text.endsWith("?"))
  ) {
    return undefined;
  }
  return { items, line: heading.position.start.line };
}

export function inlineBlock(node) {
  let text = "";
  const pieces = [];
  let hasHtml = false;

  function append(child, italic = false, protectedText = false) {
    if (child.type === "html") hasHtml = true;
    if (child.children) {
      for (const descendant of child.children) {
        append(
          descendant,
          italic || child.type === "emphasis",
          protectedText || child.type === "link" || child.type === "linkReference",
        );
      }
      return;
    }

    // Use a separator for inline code, images, and HTML so terms cannot span them.
    const value = child.type === "text" ? child.value : child.type === "break" ? "\n" : "\0";
    if (value) {
      const start = text.length;
      text += value;
      pieces.push({ start, end: text.length, italic, protectedText, position: child.position });
    }
  }
  append(node);
  return { text, pieces, hasHtml };
}

export function proseBlocks(blocks) {
  const prose = [];
  let referenceDepth;
  function visit(node, protectedText) {
    if (node.type === "paragraph" || node.type === "heading") {
      prose.push({ ...inlineBlock(node), protectedText, line: node.position.start.line });
    } else if (node.type === "blockquote" || node.type === "list" || node.type === "listItem") {
      for (const child of node.children) visit(child, protectedText || node.type === "blockquote");
    }
  }

  for (const node of blocks) {
    if (node.type === "heading") {
      if (node.depth <= referenceDepth) referenceDepth = undefined;
      if (referenceHeading.test(headingLabel(node))) referenceDepth = node.depth;
    }
    visit(node, referenceDepth !== undefined);
  }
  return prose;
}
