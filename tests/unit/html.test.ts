import { describe, expect, it } from "vitest";
import { html } from "../../src/web/html.js";

describe("html", () => {
  it("escapa todo valor interpolado", () => {
    const name = `<script>alert("x")</script>'&`;
    expect(html`<p title="${name}">${[name]}</p>`.value).not.toContain("<script>");
    expect(html`${name}`.value).toBe(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&#39;&amp;",
    );
  });

  it("não escapa de novo o que já é HTML e omite valores vazios", () => {
    expect(html`<ul>${[html`<li>a</li>`]}${false}${null}${undefined}${0}</ul>`.value).toBe(
      "<ul><li>a</li>0</ul>",
    );
  });
});
