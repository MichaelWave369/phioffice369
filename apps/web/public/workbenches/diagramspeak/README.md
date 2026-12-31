# DiagramSpeak369 v0.1.0

Original offline graph-to-readable-text workbench for invented/user-entered simple labeled diagrams. Open index.html directly in a modern browser. No dependency, installation, server, account, network, telemetry, automatic persistence, image ingestion, real network topology, graph execution, routing or accessibility certification.

Declare up to 32 nodes and 96 edges. Unique uppercase node aliases letter first max24; plain labels 1..80 characters, alphanumeric first, then letters/digits/spaces/dot/underscore/hyphen/parentheses. No markup, URL, scripts or arbitrary personal data. A graph is DIRECTED or UNDIRECTED; one edge per ordered/unordered endpoint pair respectively. Self-loops allowed, unknown endpoints and duplicate edges refused. Undirected endpoints canonicalized by alias. No node deletion while edges refer to it; remove edges deliberately. Change graph mode only after removing edges to avoid silently reinterpreting meaning.

Output uses deterministic alias order; directed adjacency is outgoing and incoming; undirected neighbors represented in both endpoint rows except a self-loop appears once in its one neighbor list. Edge list enumerates every edge once. All isolated nodes retained. Components are weakly connected groups for directed graphs (ignore direction), connected groups for undirected graphs. Cycle presence respects graph mode; self-loop is cycle, two mutually opposite directed edges form a directed cycle; ordinary undirected single edge is not cycle. No path execution, graph semantics, inferred workflow state or accessibility guarantee. Text is readable structure derived only from declared inputs; not automatically generated alternative text for images.

Drafts block export; edits validated atomically. CSV includes all nodes, edge records, component index and isolated flags. Aliases/labels restricted for formula-inert CSV. Download text for manual review. Canonical JSON backup contains graph only, SHA-256 consistency not authenticity. Max64 KiB exact UTF-8 with fatal decoder keeping BOM for refusal. Invalid, forged schema, tampered, stale async or noncanonical import leaves current graph unchanged; confirmed whole-graph replacement only. Valid re-sealed graph data can be accepted, no truth or authority. Export before closing.

Sample: directed A→B→C→A cycle, D isolated, E→F separate component. Six nodes, four edges, three weak components, one isolated, cycle YES. All fictional labels.

Node 22+: node --test test.cjs. Browser: sample, verify all nodes incl D and explicit cycle; reject connected node deletion and mode switch; remove C→A then cycle NO; add self-loop to D cycle YES, isolated zero; reject malformed/BOM selected file and stale async import, restore canonical backup. No actual network or arbitrary site.

Distinct from evidence-driven investigation graphs, fixed routing sandboxes, CAD topology, and math art. Original MIT.
