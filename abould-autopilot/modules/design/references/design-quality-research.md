# What the quality rules rest on

Read 15 December 2026 through search and a fetch tool that summarises pages; re-check a number at its source before making it stricter. Items marked (snippet) were seen only as search results.

## Judging with models
| Finding | Consequence here | Source |
|---|---|---|
| Judges accept good work well (true positive over 96%) but catch bad work poorly (true negative under 25%), on code feedback; a few judges objecting beats majority vote | Defect-first, hard fails, one evidenced fail stands | https://arxiv.org/html/2510.11822v2 |
| Models favour text they find familiar, including their own | Judges get no builder context | https://arxiv.org/html/2410.21819 |
| Picking the better of two UIs is near chance, with a strong lean to one position | Comparison is a second signal; swap order | https://arxiv.org/html/2505.05026v4 |
| One study: visual aspects agree with experts, usability ratings inflated, few-shot often made it worse (snippet) | UX is judged by walking tasks, not by rating | https://dl.acm.org/doi/10.1007/978-3-032-30549-7_12 |
| Static screenshots hide interaction problems; models disagree with each other | UX judge lists behaviour for a person | https://arxiv.org/html/2508.16165v2 |
| Best model found about 40% of real visual changes between web pages (snippet) | Zoomed crops plus scripted checks; never rely on one look | https://arxiv.org/abs/2605.29615 |
| Few-shot examples and marked regions improved UI critique (snippet) | Reference screens; located findings | https://arxiv.org/abs/2407.08850 |

## Usability
- Ten heuristics: https://www.nngroup.com/articles/ten-usability-heuristics/
- Severity 0 to 4; one evaluator is unreliable, average three: https://www.nngroup.com/articles/how-to-rate-the-severity-of-usability-problems/

## Visual design and console patterns
- No more than 3 sizes to rank importance; hierarchy from size, value, spacing, placement: https://www.nngroup.com/articles/principles-visual-design/
- Dashboards serve a glance: encode with length and position, avoid pies and gauges for comparison: https://www.nngroup.com/articles/dashboards-preattentive/
- Most important data largest and top left; limit metrics: https://carbondesignsystem.com/data-visualization/dashboards/
- Dashboard card types (status, trend, details, events), fill the width, avoid ragged heights: https://www.patternfly.org/patterns/dashboard/design-guidelines
- Tables must support find, compare, open a row, act; readable first column; side panel over modal: https://www.nngroup.com/articles/data-tables/
- Rows 40, 48 or 56 by density; numbers right, text left, headers aligned: https://www.pencilandpaper.io/articles/ux-pattern-analysis-enterprise-data-tables
- List toolbar, pagination, detail by drawer or page: https://ant.design/docs/spec/data-list
- Detail page: breadcrumb, title matching it, actions, key facts, related: https://cloudscape.design/patterns/resource-management/details/details-page/
- Keep detail flat and grouped: https://ant.design/docs/spec/detail-page
- 8 based spacing; 3 to 5 type sizes on a product screen: https://ant.design/docs/spec/proximity and https://ant.design/docs/spec/font
- Lines of 45 to 90 characters: https://practicaltypography.com/line-length.html

The 30% column gap, 40% blank panel, 12 visible rows and 10% accent figures are this skill's own working thresholds, not published standards.
