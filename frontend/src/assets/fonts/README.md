# Inter for PDF exports

Regular and SemiBold from `@expo-google-fonts/inter` 0.4.3, under the [SIL Open Font License](LICENSE.txt). Reduced with fonttools:

    pyftsubset Inter_400Regular.ttf --unicodes="U+0020-007E,U+00A0-017F,U+0218-021B,U+1E00-1EFF,U+2010-2015,U+2018-201E,U+2020-2022,U+2026,U+2190-2193,U+20AC,U+20B9,U+2212" --no-hinting --layout-features=kern

Change COVERED in `src/features/group/pdfPages.js` when the range changes. Other characters, such as Hindi and emoji, are drawn as pictures with the device's own fonts.
