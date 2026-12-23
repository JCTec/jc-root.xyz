/* The projects, shared by the site and the CV, in two lists.

   `selected` are the full entries: tags, a title, and a description that both
   render targets show as its sentences, one bullet each. `other` is the
   compact list after them: a name, a one-line `line`, and every link.

   Entries are composed from string codes; the lists and their links are
   structure, not copy. Display order is each array; the p<n> codes are
   identifiers, not positions, so an entry can move without renumbering every
   other one in three catalogs. The CV renders these same lists in this same
   order, so a project added here reaches the PDF with no second step.

   `repos` is a list because one project can span several repositories. A
   repo's `name` labels its link; without one the link carries the project's
   name. Repository names are identifiers, not copy, which is why they live
   here rather than in the catalogs.

   `image` is a wide banner under /icons/projects/, cut from the app's own
   marketing banner by scripts/project-images.sh, with `imageAlt` its
   description. The page shows it across the bottom of a selected entry; the
   CV does not. */

/** Both lists, in display order. `s` resolves a string code for one locale. */
export function projectCards(s) {
    return {
        selected: [
            {
                tags: s("p7_tags"), name: s("p7_name"), description: s("p7_desc"),
                image: "/icons/projects/sideshore.webp", imageAlt: s("p7_image_alt"),
                siteURL: "https://sideshore.org/",
                appStoreURL: "https://apps.apple.com/app/sideshore/id6820650870", repos: [],
            },
            {
                tags: s("p8_tags"), name: s("p8_name"), description: s("p8_desc"),
                appStoreURL: null,
                repos: [
                    { name: "zhen-core", url: "https://github.com/zhen-swift/zhen-core" },
                    { name: "zhen-app", url: "https://github.com/zhen-swift/zhen-app" },
                    { name: "zhen-study", url: "https://github.com/zhen-swift/zhen-study" },
                ],
            },
            {
                tags: s("p12_tags"), name: s("p12_name"), description: s("p12_desc"),
                appStoreURL: null, repos: [{ url: "https://github.com/JCTec/SoundView" }],
            },
            {
                tags: s("p2_tags"), name: s("p2_name"), description: s("p2_desc"),
                image: "/icons/projects/mythlog.webp", imageAlt: s("p2_image_alt"),
                appStoreURL: "https://apps.apple.com/app/mythlog/id6797111874", repos: [],
            },
        ],
        other: [
            {
                name: s("p14_name"), line: s("p14_line"),
                siteURL: "https://moodflow.org/",
                appStoreURL: "https://apps.apple.com/app/moodflow/id6839636045", repos: [],
            },
            {
                name: s("p1_name"), line: s("p1_line"),
                appStoreURL: "https://apps.apple.com/app/tapper-counters/id6475695007",
                repos: [{ url: "https://github.com/JCTec/Tapper" }],
            },
            {
                name: s("p4_name"), line: s("p4_line"),
                appStoreURL: "https://apps.apple.com/app/ibase/id1346871946",
                repos: [{ url: "https://github.com/JCTec/iBase" }],
            },
            {
                name: s("p3_name"), line: s("p3_line"),
                appStoreURL: null, repos: [{ url: "https://github.com/swift-calendar/icalendarkit" }],
            },
            { name: s("p11_name"), line: s("p11_line"), appStoreURL: null, repos: [] },
            {
                name: s("p6_name"), line: s("p6_line"),
                siteURL: "https://afterdarkstories.mx", appStoreURL: null, repos: [],
            },
            {
                name: s("p9_name"), line: s("p9_line"),
                appStoreURL: null, repos: [{ url: "https://github.com/JCTec/jc-root.xyz" }],
            },
            {
                name: s("p13_name"), line: s("p13_line"),
                appStoreURL: null,
                repos: [
                    { name: "musee-rodin-companion-ios", platform: "iOS", url: "https://github.com/JCTec/musee-rodin-companion-ios" },
                    { name: "musee-rodin-companion-android", platform: "Android", url: "https://github.com/JCTec/musee-rodin-companion-android" },
                ],
            },
        ],
    };
}

/** A card's outbound links in the order the card shows them: the site, the
    App Store, then each repository. The site words each link from `kind` and
    `name`; the CV shows the bare URL. One list for both, so a link cannot
    appear on one render target and not the other. */
export function projectLinks(project) {
    return [
        ...(project.siteURL ? [{ kind: "site", url: project.siteURL }] : []),
        ...(project.appStoreURL
            ? [{ kind: "appStore", url: project.appStoreURL, name: project.name }]
            : []),
        ...project.repos.map((repo) => ({
            kind: "repo", url: repo.url, name: repo.name ?? project.name,
            ...(repo.platform ? { platform: repo.platform } : {}),
        })),
    ];
}
