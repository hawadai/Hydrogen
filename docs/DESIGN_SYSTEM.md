# Design system

Tokens live in `frontend/src/styles/index.css`; Tailwind classes such as `bg-card`,
`text-muted` and `border-line` follow the active theme.

Visitors choose light or dark, emerald (the default) or blue, and the moving background, all in Settings.
The emerald theme:

| Token | Dark | Light |
|---|---|---|
| bg / surface | #070909 / #0C0F10 | #F7F9F9 / #FFFFFF |
| card / raised | #101415 / #1B2122 | #FFFFFF / #EDF2F2 |
| fg / muted | #F5F8F8 / #B7C2C4 | #0C1416 / #475458 |
| primary / accent | #F2F7F7 / #2FCF96 | #0F1719 / #12805C |
| low / moderate / high / unknown | #34D399 #FBBF24 #F87171 #94A3B8 | #046C4E #8A5300 #B91C1C #5B6B73 |

The risk colours are the same in both themes and are used only for warnings.

**Type:** Plus Jakarta Sans and Noto Sans Devanagari (self-hosted), and the system monospace font for evidence.

**Risk states** always pair colour with an icon and words: ShieldCheck, TriangleAlert,
ShieldAlert, CircleHelp.

**Components** (`frontend/src/components`)

| File | Exports |
|---|---|
| `ui/primitives` | Button, ButtonLink, Card, Input, Textarea, Select |
| `ui/feedback` | Modal, ConfirmationDialog, EmptyState, ErrorState, SkeletonLoader, Toast |
| `ui/toggles` | ThemeToggle, LanguageSwitcher |
| `layout/` | AppLayout, Sidebar, Navbar, LandingNav, Footer, Logo |
| `scanners/` | ScannerShell, ScanLoader, FileUploader, AiConsent, RiskAssessment, RiskMeter, RiskBadge, WarningIndicator, RecommendationCard, Highlight |
| `dashboard/` | ToolCard, ToolGrid, HeroVisual |
| `reports/` | ReportCard, ReportForm, CategoryChart, TrendChart |
| `academy/`, `emergency/` | QuizCard, AchievementBadge, Checklist |

**Motion:** the hero and its section titles share one movement: words rising from behind an edge. Elsewhere motion answers an action:
pages and quiz questions settle in, fold-outs open, a finished check replaces its spinner, and light and dark open as a circle from the button.
Everything uses `--ease-out` or `--ease-in-out` and stays under 0.3 s, except the hero, the theme circle and the score ring. Data people are reading does not move.
`prefers-reduced-motion` is respected.

To override padding on a Button or Card, use Tailwind's important suffix (`p-0!`), since the
component's own padding otherwise wins.
