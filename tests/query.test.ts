import { describe, it, expect } from "vitest";
import { Query, SortDirection, escapeSolr, quoteSpaces } from "../src/query/query.js";

describe("Query – Solr string building", () => {
  it("returns *:* when empty", () => {
    expect(new Query().toString()).toBe("*:*");
  });

  it("AND-joins multiple clauses", () => {
    const q = new Query().author("Hawking, S").year(2020);
    expect(q.toString()).toBe(`author:"Hawking, S" AND year:2020`);
  });

  it("author wraps in quotes", () => {
    expect(new Query().author("Einstein, A").toString()).toBe(`author:"Einstein, A"`);
  });

  it("firstAuthor prefixes with ^", () => {
    expect(new Query().firstAuthor("Hawking").toString()).toBe(`author:"^Hawking"`);
  });

  it("yearRange emits Solr range", () => {
    expect(new Query().yearRange(2000, 2023).toString()).toBe("year:[2000 TO 2023]");
  });

  it("property emits property: clause", () => {
    expect(new Query().property("refereed").toString()).toBe("property:refereed");
  });

  it("minCitations emits range", () => {
    expect(new Query().minCitations(100).toString()).toBe("citation_count:[100 TO *]");
  });

  it("title quotes multi-word values", () => {
    expect(new Query().title("black holes").toString()).toBe(`title:"black holes"`);
  });

  it("title does not quote single words", () => {
    expect(new Query().title("pulsars").toString()).toBe("title:pulsars");
  });

  it("keyword quotes multi-word values", () => {
    expect(new Query().keyword("neutron star").toString()).toBe(`keyword:"neutron star"`);
  });

  it("raw appends verbatim", () => {
    expect(new Query().raw("property:openaccess").toString()).toBe("property:openaccess");
  });

  it("fulltext escapes special chars", () => {
    const q = new Query().fulltext("LHC+results");
    expect(q.toString()).toContain("\\+");
  });
});

describe("Query – parameter setters", () => {
  it("rows caps at 2000", () => {
    const q = new Query().rows(9999);
    expect(q._rows).toBe(2000);
  });

  it("rows sets correctly below 2000", () => {
    const q = new Query().rows(50);
    expect(q._rows).toBe(50);
  });

  it("cursor sets the cursor mark", () => {
    const q = new Query().cursor("AoE=");
    expect(q._cursor).toBe("AoE=");
  });

  it("fields overrides defaults", () => {
    const q = new Query().fields("title", "bibcode");
    expect(q._fields).toEqual(["title", "bibcode"]);
  });
});

describe("Query – immutability", () => {
  it("each method returns a new instance", () => {
    const q1 = new Query();
    const q2 = q1.author("Einstein");
    expect(q1).not.toBe(q2);
    expect(q1.toString()).toBe("*:*");
    expect(q2.toString()).toContain("Einstein");
  });

  it("original is unchanged after multiple chained calls", () => {
    const base = new Query().property("refereed");
    const derived = base.author("Hawking").year(2020);
    expect(base.toString()).toBe("property:refereed");
    expect(derived.toString()).toContain("refereed");
    expect(derived.toString()).toContain("Hawking");
    expect(derived.toString()).toContain("2020");
  });
});

describe("Query – toParams()", () => {
  it("contains q, fl, rows, start", () => {
    const sp = new Query().author("Einstein").toParams();
    expect(sp.get("q")).toContain("Einstein");
    expect(sp.get("fl")).toBeTruthy();
    expect(sp.get("rows")).toBeTruthy();
    expect(sp.get("start")).toBe("0");
  });

  it("includes sort when set", () => {
    const sp = new Query().sort("citation_count", SortDirection.Desc).toParams();
    expect(sp.get("sort")).toBe("citation_count desc");
  });

  it("includes hl params when highlight is set", () => {
    const sp = new Query().highlight("abstract").toParams();
    expect(sp.get("hl")).toBe("true");
    expect(sp.get("hl.fl")).toContain("abstract");
  });

  it("includes facet params when facets set", () => {
    const sp = new Query().facet("author_facet").toParams();
    expect(sp.get("facet")).toBe("true");
    expect(sp.getAll("facet.field")).toContain("author_facet");
  });

  it("includes cursorMark when cursor is set", () => {
    const sp = new Query().cursor("AoE=").toParams();
    expect(sp.get("cursorMark")).toBe("AoE=");
  });
});

describe("escapeSolr", () => {
  it("escapes + - & | ! ( ) etc.", () => {
    expect(escapeSolr("a+b")).toContain("\\+");
    expect(escapeSolr("a-b")).toContain("\\-");
    expect(escapeSolr("a:b")).toContain("\\:");
  });

  it("does not escape normal alphanumeric", () => {
    expect(escapeSolr("blackholes2020")).toBe("blackholes2020");
  });
});

describe("quoteSpaces", () => {
  it("wraps strings containing spaces", () => {
    expect(quoteSpaces("black holes")).toBe('"black holes"');
  });

  it("returns as-is when no spaces", () => {
    expect(quoteSpaces("pulsars")).toBe("pulsars");
  });
});
