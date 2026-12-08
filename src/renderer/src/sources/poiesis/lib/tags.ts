/**
 * A word in the poem can be tagged with the keyword it stands for, so river(0.3) can run as
 * drift(0.3). The tag is kept in the poem's text between the word and its bracket, as
 * river⟨drift⟩(0.3). The editor hides it and shows the keyword above the word instead
 * (ui/tagging.ts), and everywhere the poem is shown (the performance window, the log) it's taken
 * out (plainText), so only the words are seen.
 */

export const TAG_OPEN = '⟨'
export const TAG_CLOSE = '⟩'

/** A keyword or JavaScript name */
export const NAME = '[A-Za-z_$][\\w$]*'

/** A tag on a word: the word, then the keyword in ⟨⟩ */
export const TAGGED = new RegExp(`(${NAME})${TAG_OPEN}(${NAME})${TAG_CLOSE}`, 'g')

/** The poem as it's shown: without its tags */
export const plainText = (text: string): string =>
  text.replace(new RegExp(`${TAG_OPEN}${NAME}${TAG_CLOSE}`, 'g'), '')

/**
 * Code with each tagged word replaced by its keyword, padded with spaces so every other character
 * keeps its place (errors still point at the right spot): river⟨drift⟩( → drift       (
 */
export const tagsToCode = (code: string): string =>
  code.replace(TAGGED, (whole, _word: string, keyword: string) => keyword.padEnd(whole.length, ' '))
