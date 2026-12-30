"use client";

import React, { useEffect, useRef } from "react";
import { Bold, Heading2, Link2, List, ListOrdered, Pilcrow } from "lucide-react";

/** Drops anything that could run code, since article HTML is shown inside the dashboard. */
function safeHtml(html: string): string {
  const withParagraphs = /<(p|ul|ol|h[1-6])\b/i.test(html)
    ? html
    : html
        .split(/\n{2,}/)
        .filter((t) => t.trim())
        .map((t) => `<p>${t.trim()}</p>`)
        .join("");
  const doc = new DOMParser().parseFromString(withParagraphs, "text/html");
  doc.querySelectorAll("script,style,iframe,object,embed").forEach((el) => el.remove());
  doc.querySelectorAll("*").forEach((el) => {
    for (const { name, value } of [...el.attributes]) {
      if (/^on/i.test(name) || /^\s*javascript:/i.test(value)) el.removeAttribute(name);
    }
  });
  return doc.body.innerHTML;
}

const TOOLS = [
  { label: "Heading", icon: Heading2, command: "formatBlock", value: "h2" },
  { label: "Normal text", icon: Pilcrow, command: "formatBlock", value: "p" },
  { label: "Bold", icon: Bold, command: "bold" },
  { label: "Bullet list", icon: List, command: "insertUnorderedList" },
  { label: "Numbered list", icon: ListOrdered, command: "insertOrderedList" },
];

export function RichText({
  initial,
  onChange,
  readOnly,
  label,
}: {
  initial: string;
  onChange: (html: string) => void;
  readOnly: boolean;
  label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ref.current) ref.current.innerHTML = safeHtml(initial);
    // The browser owns the text after this, so it must not be reset while typing.
  }, [initial]);

  const changed = () => onChange(ref.current?.innerHTML ?? "");

  // execCommand is old but is the only built-in rich text command, and works in every browser.
  const run = (command: string, value?: string) => {
    ref.current?.focus();
    document.execCommand("defaultParagraphSeparator", false, "p");
    document.execCommand(command, false, value);
    changed();
  };

  const addLink = () => {
    const url = window.prompt("Web address to link to", "https://");
    if (url && /^(https?:\/\/.+|mailto:.+|\/.*)/i.test(url)) run("createLink", url);
  };

  const toolClass = "grid size-10 place-items-center rounded-sm text-brand-primary-dark hover:bg-brand-tint";

  return (
    <div className="rounded-sm border border-brand-field">
      {readOnly ? null : (
        <div role="toolbar" aria-label="Formatting" className="flex flex-wrap gap-1 border-b border-brand-line p-1">
          {TOOLS.map(({ label: name, icon: Icon, command, value }) => (
            <button
              key={name}
              type="button"
              title={name}
              aria-label={name}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => run(command, value)}
              className={toolClass}
            >
              <Icon size={18} />
            </button>
          ))}
          <button
            type="button"
            title="Link"
            aria-label="Link"
            onMouseDown={(e) => e.preventDefault()}
            onClick={addLink}
            className={toolClass}
          >
            <Link2 size={18} />
          </button>
        </div>
      )}
      <div
        ref={ref}
        role="textbox"
        aria-multiline
        aria-label={label}
        aria-readonly={readOnly}
        tabIndex={0}
        contentEditable={!readOnly}
        suppressContentEditableWarning
        onFocus={() => document.execCommand("defaultParagraphSeparator", false, "p")}
        onInput={changed}
        onPaste={(e) => {
          // Pasting from Word or a website would bring its styling along.
          e.preventDefault();
          document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
        }}
        className={`rich-text max-h-[46vh] min-h-56 overflow-y-auto px-4 py-3 ${readOnly ? "bg-brand-page [&_svg]:max-w-24" : ""}`}
      />
    </div>
  );
}
