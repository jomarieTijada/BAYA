# Word practice orthography

The preview policy `lesson-modern-1` follows the stored Filipino and Unicode pairs in `apps/mobile/content/baybayinCharactersData.ts`. This is evidence of the spellings taught in the app. Formal approval for word assessment is pending.

- Independent A, E/I and O/U each occupy one written unit.
- A consonant has an inherent A. U+1712 and U+1713 replace that vowel with E/I and O/U respectively. U+1714 cancels it, including on written final consonants. NG is one consonant.
- The DA body in the lesson can be read with D or R. A shared DA/RA reading does not add a second visual answer. The model additionally recognizes the distinct modern RA family (U+170D). Its four classes retain their identity and trigger uncertainty in this preview.
- Trim outer whitespace and normalize to NFC. Internal whitespace, punctuation, isolated or repeated modifiers, a modified independent vowel and U+1715 are outside the single-word lesson policy.
- Only the 17 existing lesson word pairs supply the preview dictionary. Automatic transliteration cannot approve loanwords, alternate orthographies or new assessment items. No new formal vocabulary or reward schedule has been authorized.
