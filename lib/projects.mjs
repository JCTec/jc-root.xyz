/* The projects, in two forms: the CV's two lists, and the home page's shelf.

   `projectCards` is what the CV prints. `selected` are the full entries: tags,
   a title, and a description shown as its sentences, one bullet each. `other`
   is the compact list after them: a name, a one-line `line`, and every link.
   `shelfApps` is what the home page shows: an icon each, and for the chosen
   one a picture, a short line, its devices and its links.

   Entries are composed from string codes; the lists and their links are
   structure, not copy. Display order is each array; the p<n> codes are
   identifiers, not positions, so an entry can move without renumbering every
   other one in three catalogs. The two forms share names and codes, not
   layout: a project added to one has to be added to the other if it belongs
   on both, and cv.test.mjs lists the few that do not.

   `repos` is a list because one project can span several repositories. A
   repo's `name` labels its link; without one the link carries the project's
   name. Repository names are identifiers, not copy, which is why they live
   here rather than in the catalogs. */

/** The CV's two lists, in display order. `s` resolves a string code for one locale. */
export function projectCards(s) {
    return {
        selected: [
            {
                tags: s("p7_tags"), name: s("p7_name"), description: s("p7_desc"),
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

/** A card's outbound links in the order the CV prints them: the site, the App
    Store, then each repository. */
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

/** The home page's shelf, in display order. `slug` is the panel's address
    (`/#zhen`) and names its two files under /icons/projects/: `<slug>.webp`,
    the picture, and `<slug>-icon.webp`. `links` are worded for the shelf
    already; a project with none shows "Coming soon" in their place. */
export function shelfApps(s) {
    const appStore = (url) => ({ label: s("link_short_appstore"), url });
    const macAppStore = (url) => ({ label: s("link_short_macappstore"), url });
    const site = (url) => ({ label: s("link_short_site"), url });
    // A project with one repository per platform names the platform, so its
    // links do not all read "Code".
    const code = (url, platform) => ({
        label: s("link_short_repo") + (platform ? ` (${platform})` : ""), url,
    });
    return [
        {
            slug: "sideshore", name: s("p7_name"), line: s("p7_short"),
            devices: s("p7_devices"), imageAlt: s("p7_shot_alt"),
            links: [
                appStore("https://apps.apple.com/app/sideshore/id6820650870"),
                site("https://sideshore.org/"),
            ],
        },
        {
            slug: "soundview", name: s("p12_name"), line: s("p12_short"),
            devices: s("p12_devices"), imageAlt: s("p12_shot_alt"),
            links: [
                code("https://github.com/JCTec/SoundView"),
            ],
        },
        {
            slug: "mythlog", name: s("p2_name"), line: s("p2_short"),
            devices: s("p2_devices"), imageAlt: s("p2_shot_alt"),
            links: [
                macAppStore("https://apps.apple.com/app/mythlog/id6797111874"),
            ],
        },
        {
            slug: "zhen", name: s("p8_name"), line: s("p8_short"),
            devices: s("p8_devices"), imageAlt: s("p8_shot_alt"),
            links: [
                code("https://github.com/zhen-swift"),
            ],
        },
        {
            slug: "moodflow", name: s("p14_name"), line: s("p14_short"),
            devices: s("p14_devices"), imageAlt: s("p14_shot_alt"),
            links: [
                appStore("https://apps.apple.com/app/moodflow/id6839636045"),
                site("https://moodflow.org/"),
            ],
        },
        {
            slug: "dyslexify", name: s("p15_name"), line: s("p15_short"),
            devices: s("p15_devices"), imageAlt: s("p15_shot_alt"),
            links: [
                appStore("https://apps.apple.com/app/dyslexify/id6808084266"),
                code("https://github.com/JCTec/Dyslexify"),
            ],
        },
        {
            slug: "tapper", name: s("p1_name"), line: s("p1_short"),
            devices: s("p1_devices"), imageAlt: s("p1_shot_alt"),
            links: [
                appStore("https://apps.apple.com/app/tapper-counters/id6475695007"),
                code("https://github.com/JCTec/Tapper"),
            ],
        },
        {
            slug: "ibase", name: s("p4_name"), line: s("p4_short"),
            devices: s("p4_devices"), imageAlt: s("p4_shot_alt"),
            links: [
                appStore("https://apps.apple.com/app/ibase/id1346871946"),
                code("https://github.com/JCTec/iBase"),
            ],
        },
        {
            slug: "perch", name: s("p16_name"), line: s("p16_short"),
            devices: s("p16_devices"), imageAlt: s("p16_shot_alt"),
            links: [],
        },
        {
            slug: "spruegen", name: s("p17_name"), line: s("p17_short"),
            devices: s("p17_devices"), imageAlt: s("p17_shot_alt"),
            links: [
                code("https://github.com/JCTec/spruegen"),
            ],
        },
        {
            slug: "rodin", name: s("p13_name"), line: s("p13_short"),
            devices: s("p13_devices"), imageAlt: s("p13_shot_alt"),
            links: [
                code("https://github.com/JCTec/musee-rodin-companion-ios", "iOS"),
                code("https://github.com/JCTec/musee-rodin-companion-android", "Android"),
            ],
        },
    ];
}

/** The two repositories the home page names in a sentence under the shelf: a
    package its author co-maintains, and this site. */
export function openSource(s) {
    return {
        kit: { name: s("p3_name"), url: "https://github.com/swift-calendar/icalendarkit" },
        site: { name: s("also_site"), url: "https://github.com/JCTec/jc-root.xyz" },
    };
}
