# GitHub Repository Language Graph

[English](README.md) | 한국어

GitHub 프로필과 저장소의 언어 비율을 바이트 기준으로 보여줍니다.

![저장소 언어 통계](https://github-repository-language-graph-wi.vercel.app/api?username=snowykte0426&repo=github-repository-language-graph-widget)

## 사용법

```markdown
![사용 언어](https://github-repository-language-graph-wi.vercel.app/api?username=snowykte0426)
```

**프로필 필터**

```text
/api?username=snowykte0426&include_forks=true&exclude_repos=archive,dotfiles
```

## 매개변수

| 매개변수 | 설명 | 기본값 |
| --- | --- | --- |
| `username` | GitHub 사용자명 (필수) | — |
| `repo` | 저장소 이름. 생략하면 계정의 공개 저장소를 집계합니다. | — |
| `include_forks` | 프로필 집계에 포크 포함 | `false` |
| `exclude_repos` | 프로필 집계에서 제외할 저장소 이름 (쉼표로 구분) | — |
| `theme` | [카드 테마](#테마) | `auto` |
| `langs_count` | 표시할 언어 수 (1–100), 나머지는 Other로 표시 | `20` |
| `width` | 카드 너비 (300–1000px) | `495` |
| `precision` | 백분율 소수 자릿수 (0–6) | `1` |

## 테마

`auto`, `light`, `dark`, `github_dark_dimmed`, `dracula`, `nord`, `tokyonight`, `one_dark`, `monokai`, `gruvbox`, `gruvbox_light`, `solarized_dark`, `solarized_light`, `catppuccin_mocha`, `catppuccin_latte`, `rose_pine`

## 라이선스

[MIT](LICENSE)
