# install-claude-tools.ps1
# Stage 10: install the approved, PINNED, project-scoped Claude Code tools into voyagehub-v2/.claude
# - Copies files only. Never overwrites anything that already exists (it skips and warns).
# - Downloads sources OUTSIDE the repo, into C:\Projects\AI_Travel_Pro\_claude-sources
# - Each source is checked out at an exact commit (pinned), and the commit is verified.
# - Refuses to run on the main branch.
# Plugins (Ponytail, typescript-lsp, pyright-lsp, claude-md-management) are NOT handled here;
# they are installed separately with /plugin inside Claude Code.

$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot          # script lives in <repo>\scripts
$SrcRoot  = "C:\Projects\AI_Travel_Pro\_claude-sources"
$Claude   = Join-Path $RepoRoot ".claude"

# --- Safety checks ----------------------------------------------------------
if (-not (Test-Path (Join-Path $RepoRoot "CLAUDE.md"))) {
    throw "CLAUDE.md not found in $RepoRoot. Put this script in voyagehub-v2\scripts and run it from there."
}
$branch = (git -C $RepoRoot rev-parse --abbrev-ref HEAD).Trim()
if ($branch -eq "main") {
    throw "You are on 'main'. Create a branch first: git switch -c chore/claude-tools"
}
Write-Host "Repo:   $RepoRoot"
Write-Host "Branch: $branch"
Write-Host "Sources folder: $SrcRoot"
New-Item -ItemType Directory -Force -Path $SrcRoot | Out-Null

# --- Pinned sources -----------------------------------------------------------
$Sources = @{
    superpowers = @{ Url = "https://github.com/obra/superpowers.git";               Sha = "22f0b463e7a5e579904dd6211a520321035526f7" }
    ecc         = @{ Url = "https://github.com/affaan-m/everything-claude-code.git"; Sha = "b38be6a7f6350964d59328b52f0624e1d1d552d1" }
    vercel      = @{ Url = "https://github.com/vercel-labs/agent-skills.git";        Sha = "1a2c79d4e6c4a2283dc2c614b6538cbe1ed5ca62" }
    impeccable  = @{ Url = "https://github.com/pbakaus/impeccable.git";              Sha = "c3bb418ee38ee49a6b999b7752c1368f3123a2bd" }
    emil        = @{ Url = "https://github.com/emilkowalski/skills.git";             Sha = "c8a79627b59d72d764d6ab6f2c87c09a48169833" }
    designmd    = @{ Url = "https://github.com/VoltAgent/awesome-design-md.git";     Sha = "fcc70284932276d085f01ef9f83edde90b1258cb" }
}

function Get-Pinned([string]$Name) {
    $url = $Sources[$Name].Url
    $sha = $Sources[$Name].Sha
    $dir = Join-Path $SrcRoot $Name
    if (-not (Test-Path $dir)) {
        Write-Host "Cloning $Name ..."
        git clone --quiet $url $dir | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "Clone failed: $url" }
    }
    git -C $dir fetch --quiet origin | Out-Null
    git -C $dir checkout --quiet --detach $sha | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Checkout of pinned commit failed for $Name" }
    $head = (git -C $dir rev-parse HEAD).Trim()
    if ($head -ne $sha) { throw "Pin mismatch for $Name (got $head)" }
    Write-Host "Pinned $Name at $($sha.Substring(0,7))"
    return $dir
}

$script:Added   = 0
$script:Skipped = 0
function Copy-New([string]$From, [string]$To) {
    if (-not (Test-Path $From)) { throw "Missing in source: $From" }
    if (Test-Path $To) {
        Write-Warning "Already exists, skipped: $To"
        $script:Skipped++
        return
    }
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $To) | Out-Null
    Copy-Item -Recurse -Path $From -Destination $To
    Write-Host "  + $($To.Substring($RepoRoot.Length + 1))"
    $script:Added++
}

$skills = Join-Path $Claude "skills"
$agents = Join-Path $Claude "agents"
$rules  = Join-Path $Claude "rules"

# --- Superpowers: the missing brainstorming skill ---------------------------
$sp = Get-Pinned "superpowers"
Copy-New (Join-Path $sp "skills\brainstorming") (Join-Path $skills "brainstorming")

# --- ECC: selected skills, agents and rules (no hooks, no commands) ----------
$ecc = Get-Pinned "ecc"
$eccSkills = @(
    "typescript-patterns", "react-performance", "react-testing", "accessibility",
    "fastapi-patterns", "python-patterns", "python-testing", "api-design", "error-handling",
    "cost-aware-llm-pipeline", "postgres-patterns", "database-migrations",
    "git-workflow", "docker-patterns", "deployment-patterns"
)
foreach ($n in $eccSkills) { Copy-New (Join-Path $ecc "skills\$n") (Join-Path $skills $n) }

$eccAgents = @(
    "typescript-reviewer", "react-reviewer", "fastapi-reviewer", "python-reviewer",
    "database-reviewer", "security-reviewer", "silent-failure-hunter", "react-build-resolver"
)
foreach ($n in $eccAgents) { Copy-New (Join-Path $ecc "agents\$n.md") (Join-Path $agents "$n.md") }

# Rules: common = always loaded; typescript/python = only when Claude works on those files.
# Skipped on purpose: agents.md and hooks.md (they describe ECC agents/hooks we did not install).
$eccRules = @{
    common     = @("code-review", "coding-style", "development-workflow", "git-workflow", "patterns", "performance", "security", "testing")
    typescript = @("coding-style", "patterns", "security", "testing")
    python     = @("coding-style", "fastapi", "patterns", "security", "testing")
}
foreach ($pack in $eccRules.Keys) {
    foreach ($n in $eccRules[$pack]) {
        Copy-New (Join-Path $ecc "rules\$pack\$n.md") (Join-Path $rules "$pack\$n.md")
    }
}

# --- Vercel: React Native skills -------------------------------------------
$vc = Get-Pinned "vercel"
Copy-New (Join-Path $vc "skills\react-native-skills") (Join-Path $skills "react-native-skills")

# --- Impeccable: THE design skill (Claude Code version) ----------------------
$imp = Get-Pinned "impeccable"
Copy-New (Join-Path $imp ".claude\skills\impeccable") (Join-Path $skills "impeccable")

# --- Emil Kowalski: app animation and UI robustness skills -----------------
$em = Get-Pinned "emil"
foreach ($n in @("animate-expo", "break-ui", "review-animations", "emil-design-eng")) {
    Copy-New (Join-Path $em "skills\$n") (Join-Path $skills $n)
}

# --- awesome-design-md: 84 example DESIGN.md files (reference library) ------
# Not copied into the repo. Kept pinned in the sources folder so Claude Code can read
# examples (e.g. airbnb, uber, oura) when Impeccable writes docs/DESIGN.md.
$dm = Get-Pinned "designmd"
Write-Host "  = design examples available at $(Join-Path $dm 'design-md')"

# --- Record exactly what was installed (lock file) -----------------------------
$lock = Join-Path $Claude "SOURCES.md"
if (-not (Test-Path $lock)) {
    $lines = @(
        "# Pinned sources for .claude/ (installed by scripts/install-claude-tools.ps1)",
        "",
        "| Source | Commit | Installed |",
        "|---|---|---|",
        "| obra/superpowers | $($Sources.superpowers.Sha) | skills/brainstorming |",
        "| affaan-m/everything-claude-code | $($Sources.ecc.Sha) | 15 skills, 8 agents, rules common/typescript/python |",
        "| vercel-labs/agent-skills | $($Sources.vercel.Sha) | skills/react-native-skills |",
        "| pbakaus/impeccable | $($Sources.impeccable.Sha) | skills/impeccable |",
        "| emilkowalski/skills | $($Sources.emil.Sha) | skills/animate-expo, break-ui, review-animations, emil-design-eng |",
        "| VoltAgent/awesome-design-md | $($Sources.designmd.Sha) | not copied; examples read from C:\Projects\AI_Travel_Pro\_claude-sources\designmd\design-md |",
        "",
        "To update a tool: change its commit in the script, review the diff, and re-run on a new branch."
    )
    Set-Content -Path $lock -Value $lines -Encoding UTF8
    Write-Host "  + .claude\SOURCES.md"
}

Write-Host ""
Write-Host "Done. Added: $script:Added   Skipped (already existed): $script:Skipped"
Write-Host "Skills: $((Get-ChildItem $skills -Directory).Count)   Agents: $((Get-ChildItem $agents -File).Count)   Rule files: $((Get-ChildItem $rules -Recurse -File).Count)"
