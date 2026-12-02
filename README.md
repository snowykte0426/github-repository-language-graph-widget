# GitHub Repository Language Graph

English | [한국어](README.ko.md)

Language stats by bytes for a GitHub profile or repository.

![Repository languages](https://github-repository-language-graph-wi.vercel.app/api?username=snowykte0426&repo=github-repository-language-graph-widget)

## Usage

```markdown
![Languages](https://github-repository-language-graph-wi.vercel.app/api?username=snowykte0426)
```

**Profile filters**

```text
/api?username=snowykte0426&include_forks=true&exclude_repos=archive,dotfiles
```

## Parameters

| Parameter | Description | Default |
| --- | --- | --- |
| `username` | GitHub account name (required) | — |
| `repo` | Repository name. Omit to use the account’s public repositories. | — |
| `include_forks` | Include forks in profile totals | `false` |
| `exclude_repos` | Repository names to omit from profile totals, comma-separated | — |
| `theme` | [Card theme](#themes) | `auto` |
| `langs_count` | Languages shown (1–100), remainder grouped as Other | `20` |
| `width` | Card width in pixels (300–1000) | `495` |
| `precision` | Decimal places (0–6) | `1` |

## Themes

`auto`, `light`, `dark`, `github_dark_dimmed`, `dracula`, `nord`, `tokyonight`, `one_dark`, `monokai`, `gruvbox`, `gruvbox_light`, `solarized_dark`, `solarized_light`, `catppuccin_mocha`, `catppuccin_latte`, `rose_pine`

## License

[MIT](LICENSE)
