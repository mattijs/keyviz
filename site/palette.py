"""Original color studies for the journal. No physical layout is implied."""

import re


def palette(theme):
    """Three sample caps on a strip of the proposed case finish."""
    tokens = ("case", "alpha", "modifier", "accent", "alphaLegend", "modifierLegend", "accentLegend")
    if any(not re.fullmatch(r"#[a-fA-F0-9]{6}", theme[t]) for t in tokens):
        raise ValueError("Expected six-digit palette colors")
    marks = (
        '<path d="M37 59 56 33l19 26H65v15H47V59Z"/>',
        '<path d="M40 69 55 35h3l15 34m-25-10h17" fill="none" stroke="currentColor" stroke-width="5"/>',
        '<path d="M75 38v19H37m12-13L36 57l13 13" fill="none" stroke="currentColor" stroke-width="5"/>',
    )
    parts = ['<svg class="palette" aria-hidden="true" viewBox="0 0 480 236" fill="none" stroke-linejoin="round" stroke-linecap="round">',
             '<g transform="translate(36 59) rotate(-5 200 60)">',
             '<rect y="19" width="408" height="144" rx="26" fill="#1e1b18" opacity=".10"/>',
             f'<rect y="9" width="408" height="144" rx="26" fill="{theme["case"]}"/>',
             '<rect y="9" width="408" height="144" rx="26" fill="#111" opacity=".34"/>',
             f'<rect width="408" height="144" rx="26" fill="{theme["case"]}" stroke="#fff" stroke-opacity=".23"/>',
             '<rect x="14" y="12" width="380" height="120" rx="18" fill="#19151a" fill-opacity=".72"/>']
    for i, role in enumerate(("modifier", "alpha", "accent")):
        parts.append(f'''<g transform="translate({23+i*124} -2)" fill="{theme[role]}">
          <rect y="20" width="114" height="110" rx="11"/>
          <rect y="20" width="114" height="110" rx="11" fill="#000" opacity=".32"/>
          <path d="M0 31 9 10h96l9 21v83l-12-17H12L0 114Z"/>
          <path d="M0 31 9 10h96l9 21v83l-12-17H12L0 114Z" fill="#000" opacity=".13"/>
          <rect x="8" width="98" height="103" rx="13" stroke="white" stroke-opacity=".28"/>
          <path d="M12 43V15Q12 4 24 4h65" stroke="#fff" opacity=".18" stroke-width="3"/>
          <g color="{theme[role+'Legend']}" fill="currentColor">{marks[i]}</g>
        </g>''')
    return ''.join(parts) + '</g></svg>'
