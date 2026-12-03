/** The strings of the GitHub menu: opening a file of a repository, submitting an annotation. */

import { addStrings } from '../i18n/index.js';

addStrings({
  github: 'GitHub ▾', githubOpen: '打开 GitHub 上的文件…', githubSubmit: '提交我的标注（开 pull request）…',
  githubToken: 'GitHub token', githubTokenNote: '只存在这个浏览器里，只发给 api.github.com。建议用 fine-grained token，只给要用的那个仓库：Contents 读写、Pull requests 读写（没有写权限的仓库会先 fork 到你名下，需要能建 fork 的 token）。',
  ghNoToken: '还没有 GitHub token。', ghSetToken: '去设置里填', ghRepo: '仓库（owner/name，或文件的 GitHub 地址）', ghBranch: '分支（空着就是默认分支）', ghList: '列出 .txt / .umr 文件',
  ghFile: '文件', ghNoFiles: '这个分支上没有 .txt 或 .umr 文件。', ghHow: '怎么读', ghOpenGo: '打开', ghOpenTitle: '打开 GitHub 上的文件',
  ghOpenDesc: '选仓库里的一个 .txt（原文）或 .umr 文件，在这里标注；标完用「提交我的标注」开一个 pull request。每位标注者各开各的，审定人在「审定」模式里比较、合并。',
  ghOpened: '打开了 {repo} 的 {path}（{n} 句）。标完后：GitHub ▾ → 提交我的标注。',
  ghSubmitTitle: '提交标注（pull request）', ghSubmitTo: '提交到 {repo}（{base}）：{path}', ghSubmitAs: '以 {login} 的名义，分支 annotate/{login}/…；没有这个仓库的写权限时先 fork。再次提交会更新同一个 pull request。',
  ghUnfinished: '还有 {n} 句没有图：照样可以提交，那几句是空的。', ghNote: '给审定人的话（可不写）', ghSubmitGo: '提交，开 pull request', ghPath: '文件路径（.txt 或 .umr）',
  ghStep: { fork: '正在 fork 仓库…', commit: '正在写入分支…', pull: '正在开 pull request…', merge: '正在合并…', close: '正在关闭各位标注者的 pull request…' },
  ghMadeBranch: '仓库里原来没有分支 {base}，已从默认分支建好。', ghSubmitted: '已提交：pull request #{n}', ghUpdated: '已更新 pull request #{n}', ghView: '在 GitHub 上看',
}, {
  github: 'GitHub ▾', githubOpen: 'Open a file from GitHub…', githubSubmit: 'Submit my annotation (pull request)…',
  githubToken: 'GitHub token', githubTokenNote: 'Kept in this browser only and sent only to api.github.com. A fine-grained token for the one repository is best: Contents read and write, Pull requests read and write (without write access the repository is forked to your account first, which needs a token that may create forks).',
  ghNoToken: 'No GitHub token yet.', ghSetToken: 'Add it in Settings', ghRepo: 'Repository (owner/name, or the file\'s GitHub address)', ghBranch: 'Branch (empty: the default branch)', ghList: 'List the .txt / .umr files',
  ghFile: 'File', ghNoFiles: 'This branch has no .txt or .umr file.', ghHow: 'Read it as', ghOpenGo: 'Open', ghOpenTitle: 'Open a file from GitHub',
  ghOpenDesc: 'Pick a .txt (the text) or .umr file of a repository and annotate it here; then “Submit my annotation” opens a pull request. Each annotator opens their own, and an adjudicator compares and merges them in the Adjudicate mode.',
  ghOpened: 'Opened {path} of {repo} ({n} sentences). When done: GitHub ▾ → Submit my annotation.',
  ghSubmitTitle: 'Submit the annotation (pull request)', ghSubmitTo: 'To {repo} ({base}): {path}', ghSubmitAs: 'As {login}, on the branch annotate/{login}/…; without write access to the repository it is forked first. Submitting again updates the same pull request.',
  ghUnfinished: '{n} sentences have no graph yet: it can be submitted as it is, with those empty.', ghNote: 'A note for the adjudicator (optional)', ghSubmitGo: 'Submit: open the pull request', ghPath: 'File path (.txt or .umr)',
  ghStep: { fork: 'Forking the repository …', commit: 'Writing to the branch …', pull: 'Opening the pull request …', merge: 'Merging …', close: 'Closing the annotators\' pull requests …' },
  ghMadeBranch: 'The repository had no branch {base}: it was made from the default branch.', ghSubmitted: 'Submitted: pull request #{n}', ghUpdated: 'Pull request #{n} updated', ghView: 'See it on GitHub',
});
