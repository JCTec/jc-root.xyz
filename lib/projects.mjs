/* The "Selected work" cards, shared by the site and the CV.

   Project cards are composed from string codes; the card *list* and its links
   are structure, not copy. Display order is this array; the p<n> codes are
   identifiers, not positions, so a card can move without renumbering every
   other card in two catalogs. The CV renders this same list in this same
   order, so a card added here reaches the PDF with no second step.

   `repos` is a list because one project can span several repositories. A
   repo's `name` labels its link; without one the link carries the project's
   name. Repository names are identifiers, not copy, which is why they live
   here rather than in the catalogs.

   `note` is a short line beside a card's links, or in their place on a card
   that has none yet: under the description on the page, after the tags and
   links on the CV.

   `image` is a square screenshot under /icons/projects/, cut from the app's
   App Store screenshots by scripts/project-images.sh, with `imageAlt` its
   description. The page shows it at the bottom of the card; the CV does not.
   Only the apps with App Store screenshots have one.

   `appStoreName` labels the App Store link when it is another app's listing
   (MythLog Pro links MythLog's until the Pro edition ships).

   `webOnly` keeps a card off the CV: the page shows it, the PDF does not.
   For this site's own card, which the CV has no room for and no need of. */

const MYTHLOG_APP_STORE = "https://apps.apple.com/app/mythlog/id6797111874";

/** Every card, in display order. `s` resolves a string code for one locale. */
export function projectCards(s) {
    return [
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
            tags: s("p10_tags"), name: s("p10_name"), description: s("p10_desc"),
            appStoreURL: MYTHLOG_APP_STORE, appStoreName: s("p2_name"), repos: [],
            note: s("p10_note"),
        },
        {
            tags: s("p2_tags"), name: s("p2_name"), description: s("p2_desc"),
            image: "/icons/projects/mythlog.webp", imageAlt: s("p2_image_alt"),
            appStoreURL: MYTHLOG_APP_STORE, repos: [],
        },
        {
            tags: s("p9_tags"), name: s("p9_name"), description: s("p9_desc"),
            appStoreURL: null, repos: [{ url: "https://github.com/JCTec/jc-root.xyz" }],
            webOnly: true,
        },
        {
            tags: s("p6_tags"), name: s("p6_name"), description: s("p6_desc"),
            siteURL: "https://afterdarkstories.mx", appStoreURL: null, repos: [],
        },
        {
            tags: s("p11_tags"), name: s("p11_name"), description: s("p11_desc"),
            appStoreURL: null, repos: [], note: s("p11_note"),
        },
        {
            tags: s("p1_tags"), name: s("p1_name"), description: s("p1_desc"),
            image: "/icons/projects/tapper.webp", imageAlt: s("p1_image_alt"),
            appStoreURL: "https://apps.apple.com/app/tapper-counters/id6475695007",
            repos: [{ url: "https://github.com/JCTec/Tapper" }],
        },
        {
            tags: s("p3_tags"), name: s("p3_name"), description: s("p3_desc"),
            appStoreURL: null, repos: [{ url: "https://github.com/swift-calendar/icalendarkit" }],
        },
        {
            tags: s("p4_tags"), name: s("p4_name"), description: s("p4_desc"),
            appStoreURL: "https://apps.apple.com/app/ibase/id1346871946",
            repos: [{ url: "https://github.com/JCTec/iBase" }],
        },
    ];
}

/** A card's outbound links in the order the card shows them: the site, the
    App Store, then each repository. The site words each link from `kind` and
    `name`; the CV shows the bare URL. One list for both, so a link cannot
    appear on one render target and not the other. */
export function projectLinks(project) {
    return [
        ...(project.siteURL ? [{ kind: "site", url: project.siteURL }] : []),
        ...(project.appStoreURL
            ? [{ kind: "appStore", url: project.appStoreURL, name: project.appStoreName ?? project.name }]
            : []),
        ...project.repos.map((repo) => ({ kind: "repo", url: repo.url, name: repo.name ?? project.name })),
    ];
}
