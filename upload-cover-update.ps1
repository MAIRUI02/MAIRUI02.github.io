param([switch]$NoPause)
$ErrorActionPreference = 'Stop'
$repoRoot = $PSScriptRoot
Set-Location -LiteralPath $repoRoot
function Git-Checked {
    param([string[]]$GitArgs)
    & git @GitArgs
    if ($LASTEXITCODE -ne 0) { throw ('Git 操作未完成：git ' + ($GitArgs -join ' ')) }
}
try {
    Write-Host '=== 私人阅览室：封面一键更新 ==='
    foreach ($command in @('git', 'python')) {
        if (-not (Get-Command $command -ErrorAction SilentlyContinue)) { throw ('没有找到 ' + $command) }
    }
    if (-not (Test-Path -LiteralPath (Join-Path $repoRoot '.git'))) { throw '请在网站 Git 仓库文件夹中运行。' }
    $staged = @(& git diff --cached --name-only)
    if ($LASTEXITCODE -ne 0) { throw '无法读取 Git 暂存区。' }
    if ($staged.Count -gt 0) { throw '暂存区已有其他修改。请先完成或取消它们的暂存，再运行封面上传；本次尚未提交任何文件。' }

    Write-Host '[1/4] 识别新图片，合并图片映射和裁切 JSON...'
    & python scripts/prepare-cover-update.py
    if ($LASTEXITCODE -ne 0) { throw '封面准备失败，请按上方提示检查文件。' }
    & python scripts/validate-cover-mapping.py
    if ($LASTEXITCODE -ne 0) { throw '封面检查失败，尚未上传。' }

    Write-Host '[2/4] 只提交封面图片、映射和裁切设置...'
    $coverPaths = @('new-cover-mapping.json', 'cover-overrides.json', 'assets/covers')
    if (Test-Path -LiteralPath (Join-Path $repoRoot 'mapping-imported')) { $coverPaths += 'mapping-imported' }
    Git-Checked -GitArgs (@('add', '--') + $coverPaths)
    & git diff --cached --quiet
    $diffCode = $LASTEXITCODE
    if ($diffCode -gt 1) { throw '无法检查待上传的封面修改。' }
    if ($diffCode -eq 1) {
        Git-Checked -GitArgs @('commit', '-m', ('Update covers ' + (Get-Date -Format 'yyyy-MM-dd HH:mm')))
    } else { Write-Host '没有新的封面修改，将检查是否有上次尚未推送的提交。' }

    Write-Host '[3/4] 同步远端；其他未提交的页面修改由 Git 临时保管并恢复...'
    Git-Checked -GitArgs @('-c', 'rebase.autoStash=true', 'pull', '--rebase', 'origin', 'main')
    $conflicts = @(& git diff --name-only --diff-filter=U)
    if ($LASTEXITCODE -ne 0 -or $conflicts.Count -gt 0) { throw '同步有冲突，已停止上传。请保留当前文件和 Git stash，先解决冲突。' }
    Write-Host '[4/4] 上传到 GitHub...'
    Git-Checked -GitArgs @('push', 'origin', 'main')
    Write-Host '上传完成。等待 GitHub Pages 发布后，刷新网站即可。'
    Write-Host '你的其他页面修改未包含在本次封面提交中。'
    $result = 0
} catch {
    Write-Host ('[停止] ' + $_.Exception.Message) -ForegroundColor Red
    Write-Host '已有文件和提交会保留，修正后可重新双击上传。'
    $result = 1
}
if (-not $NoPause) { Read-Host '按 Enter 关闭' | Out-Null }
exit $result
