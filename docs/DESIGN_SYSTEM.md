# Design system

Tokens live in `frontend/src/styles/index.css`; Tailwind classes such as `bg-card`,
`text-muted` and `border-line` follow the active theme.

| Token | Dark | Light |
|---|---|---|
| bg / surface | #070B14 / #0D1424 | #F8FAFC / #FFFFFF |
| card / raised | #111B2E / #172238 | #FFFFFF / #F1F5F9 |
| fg / muted | #F8FAFC / #A1AFC4 | #0F172A / #475569 |
| primary / electric | #2563EB / #3B82F6 | same |
| low / moderate / high / unknown | #22C55E #FBBF24 #F87171 #94A3B8 | #15803D #925F06 #C81E1E #475569 |

Light-theme risk and cyan colours are darkened from the brief for text contrast.

**Type:** Inter, Noto Sans Devanagari, JetBrains Mono for evidence and numbers (self-hosted).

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

**Motion:** one orchestrated moment in the hero; elsewhere motion answers an action.
`prefers-reduced-motion` is respected.

To override padding on a Button or Card, use Tailwind's important suffix (`p-0!`), since the
component's own padding otherwise wins.
