# Changelog

Changelog for **[Dark1HGL](https://github.com/dark1ltg/Dark1HGL)** (GOG-focused launcher based on Heroic).

Upstream Heroic release notes: [Heroic releases](https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher/releases). The historical section below is the old upstream changelog inherited at clone time (stops at older 2.2.x) and is kept for provenance only.

Project notes: [FORK.md](FORK.md).

---

## Fork releases (2.22.5-gog.\*\*\*)

### 2.22.5-gog.11

**AppImage:** [Heroic-2.22.5-gog.11-linux-x86_64.AppImage](https://github.com/dark1ltg/Dark1HGL/releases/download/v2.22.5-gog.11/Heroic-2.22.5-gog.11-linux-x86_64.AppImage)

- Store search drops Steam tools typed as games (Creation Kit, REDkit) and GOG packs/toolkits
- Steam appdetails results are cached during search; short titles like Portal/Doom keep fewer weak matches
- Clear while editing a linked sideload restores title/art; genres and requirements are saved on the sideload so Clear Cache offline does not drop them
- Editing the title after a store pick keeps punctuation; longer GOG titles fit the title field
- Native Linux GOG sideloads use Linux requirements; Steam day-first release dates parse cleanly
- Source zip and tar for this tag are on the release page with the AppImage

### 2.22.5-gog.10

**AppImage:** [Heroic-2.22.5-gog.10-linux-x86_64.AppImage](https://github.com/dark1ltg/Dark1HGL/releases/download/v2.22.5-gog.10/Heroic-2.22.5-gog.10-linux-x86_64.AppImage)

- Add Game has a Store details menu under the title. It searches Steam and GOG for the typed title and lists the matching games so one can be chosen, including separate versions of the same game
- The chosen game fills the title, images, description, genres, and Minimum/Recommended PC requirements. Sideload details are no longer guessed from the title alone
- Store search keeps matching Steam games and GOG titles, and leaves out unrelated catalog hits plus Steam DLC, mods, and soundtracks
- Choosing a store game keeps the store title punctuation. Clear restores the title and images from before that choice
- A chosen description is cached even when the store page has no requirements. A store release date shows even when PCGamingWiki has no date
- Source zip and tar for this tag are on the release page with the AppImage

### 2.22.5-gog.9

**AppImage:** [Heroic-2.22.5-gog.9-linux-x86_64.AppImage](https://github.com/dark1ltg/Dark1HGL/releases/download/v2.22.5-gog.9/Heroic-2.22.5-gog.9-linux-x86_64.AppImage)

- Sideload PCGamingWiki lookup treats punctuation and colon differences as the same title, follows redirects so a redirect and its target count as one page, and accepts a unique subtitle or edition when the imported title is the start of exactly one wiki title
- A dropped apostrophe can still find the wiki page, including Baldurs Gate 3
- A short franchise title stays unmatched when another wiki game also contains that title
- A series page is not used as the game page
- A spaced compound title such as Dragon Sword Awakening can still match DragonSword: Awakening
- A shared name stays unmatched when two wiki games use it, including Prey and Tomb Raider

### 2.22.5-gog.8

**AppImage:** [Heroic-2.22.5-gog.8-linux-x86_64.AppImage](https://github.com/dark1ltg/Dark1HGL/releases/download/v2.22.5-gog.8/Heroic-2.22.5-gog.8-linux-x86_64.AppImage)

- Sideloaded Add Game titles fill description, genre tags, and Minimum/Recommended system requirements from a matching PCGamingWiki page (the Steam store page linked there, or Wikipedia, when the wiki intro is empty)
- GOG store text is used only when that title is a GOG game; unmatched titles stay as before
- Lookup follows wiki redirects, accepts a missing leading “The”, and matches a packaging edition to the base game
- Steam sequel and soundtrack-style pages are ignored
- A cached description is reused only when requirements were found too; that cache stays until Clear Cache, the same way GOG library metadata is kept
- Steam and GOG descriptions keep headings and list items on separate lines
- GOG library-folder imports still show normal GOG description, genres, and requirements; missing GOG extra text is filled from the GOG product page with HTML stripped
- GOG games whose API returns requirement text instead of structured rows still show Minimum/Recommended specs

### 2.22.5-gog.7

**AppImage:** [Heroic-2.22.5-gog.7-linux-x86_64.AppImage](https://github.com/dark1ltg/Dark1HGL/releases/download/v2.22.5-gog.7/Heroic-2.22.5-gog.7-linux-x86_64.AppImage)

- After a stalled GOG write, leftover `.gogdl-resume` is removed and Play is blocked until Repair/Update finishes (no mixed old/new launch)
- A finished GOG download is still recorded if GOG metadata or folder name is missing
- “Remove from library” when the folder is gone immediately drops the Play button
- Move / Change install path refreshes the live installed-games list
- A successful GOG update is not toasted as failed just because version metadata is missing
- Windows DirectX/VC++ setup failure is an error, not “Installation Finished”
- Auto-import Scan/Import buttons unlock if the scan throws
- Download Manager disk column does not stay on **Read** after a stall
- Linux cancel matches the gogdl process, not every process whose args contain the GOG id
- Auto-import scan walks up to 128 folders deep
- GOG repair shows live write progress, aborts a silent stall, and no longer toasts “Finished repairing” on error or cancel
- Library cards and the sidebar say **no progress** during a stall even when a byte total is shown; Download Manager no longer keeps a frozen download or “Reading N MB/s” rate
- In-app “Update Available” compares `2.22.5-gog.N` fork versions (sidebar / GitHub toast)
- Native Linux GOG games no longer get a false “New Version Available” when the product API fails or lists no Linux installer
- Failed auto-import rows say “Import failed” instead of “Ready to import”
- Pause/cancel install percent is saved and read under the same key (with a fallback to the old key)

### 2.22.5-gog.6

**AppImage:** [Heroic-2.22.5-gog.6-linux-x86_64.AppImage](https://github.com/dark1ltg/Dark1HGL/releases/download/v2.22.5-gog.6/Heroic-2.22.5-gog.6-linux-x86_64.AppImage)

- Detect silent GOG update/install 0-IO stalls (~90s, including before the first Progress line) and abort with an error instead of a fake live update (does **not** fix the underlying gogdl hang)
- Cancel/pause a GOG update no longer notifies “Update Finished”; redistributable abort is recorded as abort
- Cancel is more reliable: install-info uses a separate abort id; stop/stall also `killPattern` gogdl
- Library folder remount relocates when the old path is an empty leftover
- Stale progress labeled **no progress** (Download Manager, library cards, sidebar, game page) — not “Writing to disk” / “Processing files”
- Modify Install shows an error + Retry when GOG install info fails; offline `getInstallInfo` guard actually calls `isOnline()`
- Failed manual import no longer toasts “Game Imported”; auto-import selected count fixed after import

### 2.22.5-gog.5

**AppImage:** [Heroic-2.22.5-gog.5-linux-x86_64.AppImage](https://github.com/dark1ltg/Dark1HGL/releases/download/v2.22.5-gog.5/Heroic-2.22.5-gog.5-linux-x86_64.AppImage)

- Vendored **gogdl 1.3.2** for linux x64 (`vendor/gogdl/`) with the cache-delete ordering fix ([heroic-gogdl#100](https://github.com/Heroic-Games-Launcher/heroic-gogdl/issues/100)); `downloadHelperBinaries` installs it instead of upstream v1.3.0
- Live GOG install/update progress: bytes **written** to disk; **disk reads** when percent stalls
- Activity / UI cues while a GOG update is still writing
- Report a problem can show **update** and **install** logs (not only launch.log)
- Download queue: start GOG **game** updates ahead of redistributables; keep a running game visible while redistributables queue; stop re-downloading redistributables on every update when already present

### 2.22.5-gog.4

- GOG import window **Rescan** button: re-walk folders, keep prior checks, select newly found games

### 2.22.5-gog.3

- Import records games one at a time with **found / selected / imported** counts
- Install folder metadata / shortcuts / shared redistributable check deferred until after the list finishes
- Prefer installed **Proton-CachyOS / Proton-GE** (or another Proton) over system Wine for new imports; keep an already chosen Wine version
- Fresh imports no longer all show “New Version Available” when the build checksum was missing

### 2.22.5-gog.2

- Import uses the folder you checked so Import applies to those games
- Unplugged drives are not treated as moved (no incorrect re-link)
- Connected / Drive not connected stay current while the import dialog is open
- Scans find GOG games nested deeper than four folders
- Re-link keeps existing game settings; multi-folder duplicates left for manual pick

### 2.22.5-gog.1

Initial fork AppImage cut from the GOG auto-import work:

- Steam-style **GOG library folders** with bulk / automatic import
- Watch drives, auto-import on connect, re-link moved installs
- CI/packaging: publish **x86_64 Linux AppImage only** to this fork’s GitHub Releases (no Flatpak / Windows / macOS / AUR / Flathub from this fork)

---

## Upstream historical changelog (as inherited)

## 2.2.6 Oden - Hotfix 5

### What's Changed

- [Bugfix] fix an issue on Linux and Mac where the Login is not working for the Epic Games

## 2.2.5 Oden - Hotfix 4

### What's Changed

- [Bugfix] Issues with Epic Login and refresh Library by @flavioislima in #1073
- [i18n] Translations update from Hosted Weblate by @weblate in #1075

## 2.2.4 Oden - Flatpak and other fixes

### What's Changed

- [General] Fixes Games Logs and Games settings path since they were pointing to the wrong folder on v.2.2.3.
- [General] Handle 404 errors from GOGDB.
- [Linux] Disable check for updates by default on Flatpak.
- [Linux] Fixes Default wine prefix for Flatpak

## 2.2.3 Oden - Windows and MacOS fixes

### What's Changed

- [Bugfix | Windows / MacOS] Fixes Config Path on Windows and Mac and add minimize to tray on launch setting by @flavioislima in #1059

## 2.2.2 Oden - General improvements

### What's Changed

- [General] Several improvements and fixes for GOGDL by @imLinguin in #1046
- [General] Improve navigation on touchscreen and gamepad and revert some colors by @wiryfuture in #964
- [General] Added missing alternate exe parameter for GOG Linux by @redromnon in #1024
- [General] UI improvements and additions by @8Bitz0 in #1041
- [Linux] Improve Wine version handling by @CommandMC in #1008
- [Linux] Wine-GE-Proton Compatibility by @nezd5553 in #1040
- [Linux] Flatpak preparations by @flavioislima in #515
- [Bugfix] Fixup protocol handling when Heroic is already running by @CommandMC in #1019
- [i18n] Translations update from Hosted Weblate by @weblate in #1035

## 2.2.1 Oden - Hotfix 1

### What's Changed

- [Bugfix] Library not loading, games not installing by @imLinguin in #1001
- [Bugfix] Quotes on default install path making installation fail.
- [Bugfix | Linux] Trying to run the native game through wine by @imLinguin in #1006

## 2.2.0 Oden - GOG is Here! 🎉

### Features for GOG games

- Downloading games using Galaxy API (Windows and macOS)
- Downloading games using offline installers (Linux)
- Ability to pick a game language for games that support it
- Downloading game DLCs (might not work properly with old V1 Depots)
- Ability to run native Linux games using Steam Runtime Scout (fixes issues with Baldur's Gate libssl not found error) Requires Steam

### Other changes and Fixes:

- [General] Beta-Feature: GOG implementation by @imLinguin in #872
- [General] Fix Reset Heroic + Update Electron by @flavioislima in #995
- [General] Add GOG store link on Sidebar by @flavioislima in #997
- [General] Offline mode only toggleable if allowed by @Nocccer in #970
- [General] Enable useUnknownInCatchVariables to forbid log calls with catch variables of none type string by @Nocccer in #998
- [General] Fix option check for update on startup by @Nocccer in #980
- [General] Updated Electron to v17.0.1
- [General] From now on at least one account is required (you don't have to use GOG or Epic if you don't want to 😃 )
- [General] Added "runner" (game store) indicator on GamePage
- [Windows] Fix creation of log file by @Nocccer in #979
- [Windows] Fixed manifest-path creation for EGS sync by @Nocccer in #983
- [Mac] Better Mac Installer by @olek-arsee in #960
- [Bugfix] External URLs not opening by @imLinguin in #994
- [i18n] Translations update from Hosted Weblate by @weblate in #988

## 2.1.1 Rayleigh - Improvements and Fixes

### What's Changed

- [General] Update settings section by @wiryfuture in #896
- [General] Show log output in Settings --> Log by @Nocccer in #929
- [General] Add timestamp and relined logs by @Nocccer in #939
- [Linux] Added checkbox to uninstall-modal to remove prefix as well by @Nocccer in #940
- [Linux] Wine manager minor update by @Nocccer in #938
- [Linux] Removed python check. by @Nocccer in #925
- [Linux] Fix DXVK/VKD3D installation by @flavioislima in #950
- [Bugfix] Fixed epic service status check. by @Nocccer in #932
- [i18n] Translations update from Hosted Weblate by @weblate in #923

Important: Heroic now depends on ZSTD to be installed for it to properly extract VKD3D on linux. We will try to remove that dependency on next release somehow.

## 2.1.0 Rayleigh

### What's Changed

- [General] It's now possible to navigate Heroic using a Gamepad. Support Xbox One, Playstation controllers, and a few generic ones for now. You can also use a virtual keyboard for the search input by @arielj
- [General] Heroic now will remember Window Size and position by @Nocccer
- [General] Support Ctrl+F and CMD+F shortcut to focus search bar by @arielj
- [General] Check Epic servers status and show warning messages on Install, update, launch, etc. by @flavioislima
- [General] Heroic now will store a log for every session under a folder named Logs on the Heroic config folder by @Nocccer
- [General] Add clear button (x) to search bar by @TabulateJarl8
- [General] Add more Warnings and Error Dialogs by @flavioislima
- [General] Webview improvements and fixes by @wiryfuture in #836
- [General] UI updates and fixes and other optimizations.
- [General] Translations updates by @weblate
- [General] Updated legendary to v0.20.25
- [Linux] Added Wine Downloader feature to make it easy to download new Wine-GE and Proton-GE versions (Beta) by @Nocccer and @flavioislima
- [Bugfix] Fixes login with Epic when using epic credentials #906
- [Bugfix] Fixes DLC list that was too long and was hiding the install button #891
- [Bugfix] Other small fixes.

## 2.0.2 Zoro - Hotfix 2

### What's Changed

- [Bugfix | Linux] Fix Wrong settings path (config folder that was changed from heroic to Heroic under $HOME/.config).

## 2.0.1 Zoro - Hotfix 1

### What's Changed

- [General] Add cancel button for exiting install modal by @Artumira96 in #835
- [General] Refactor and enable spatial navigation (Keyboard Navigation) by @arielj in #869
- [General] Add Login with SID as an alternative to Login with Epic by @flavioislima in #875
- [General] On Log out Heroic now will delete Epic Store credentials, list of recent games, total playing time.
- [General] Heroic now will ignore the 'The' article when sorting games.
- [Linux] Add default Wineprefix setting by @flavioislima in #866
- [Bugfix] Fix going to the library when clicking on anything on the Tools Tab
- [Bugfix] Fix game shortcuts not being created
- [Bugfix] Fixed typo with Discord RPC indicating macOS is "MacOS" when it should be "macOS" by @andylin2004 in #837
- [Bugfix] Fix RTL Languages by @flavioislima in #868
- [Bugfix] Fix Install dialog backdrop not covering the whole screen
- [Bugfix] Fix issue with some game pages breaking when the system requirements were empty (eg. Chicory: A Colorful Tale)
- [Bugfix | Linux] Fix wine prefixes not being created by @imLinguin in #845
- [i18n] Add Galego Language and several translations update from Hosted Weblate by @weblate in #823

## 2.0.0 Zoro

### What's Changed

- [General] New Layout with a Sidebar instead of a Navbar
- [General] New Game Page design
- [General] New Login system, no more need of using a SID. Login directly from the Epic Store inside Heroic.
- [General] The Store will auto-login if you use the new login system (won't do it if you already logged in on Heroic. Also, if you want to log out from Heroic, log out of the Store first, otherwise Heroic will log in again using your credentials on the store since both pages use the same cookies.
- [General] Changed how games are installed. Now both the Game page and the game card will open the same Installation Dialog with the path to choose where to install or a button to import a game.
- [General] Unreal marketplace is hidden by default now, there is a toggle in the settings to show it. (don't do that if you have a big selection of assets, right now Heroic freezes if you have 2000 assets or more, if this happens, edit the config file manually and set the option to false then restart Heroic.
- [General] Game Logs now will contain system information (hardware, SO, etc) and the game settings.
- [General] Added buttons to Clear Heroic Cache and Reset Heroic completely.
- [General] Adds Estonian, Finnish, Bulgarian and Farsi languages.
- [Windows] Support for Game Shortcuts
- [Linux] Added Wine prefix selection on game install
- [General] Improved accessibility to navigate the interface with only a keyboard
- [General] Legendary updated to v0.20.22
- [General] Several refactors, improvements, and optimizations lead Heroic to consume fewer resources like CPU and RAM. On Linux, Heroic consumes around 100MB or ram while on Windows it uses around 200MB.
- [General] Changed the way Heroic install DXVK/VKD3D completely now removing the DLLs when toggling the feature off.
- [General] The Navbar is now visible on the Login Page as well, this makes changing the settings and debugging errors easier.
- [General] Added Window menu + keyboard shortcuts to Quit, Reload and Open the Developer tools.
- [General] Added Support links on the Navbar.
- [General] Added discord and wiki links on the login screen.
- [General] Updated Legendary to version 0.20.18
- [General] Updated Electron to version 15.3
- [Windows] Implementend Desktop and Start Menu shortcuts.
- [MacOS] Support for Native games installation. With a new platform filter.
- [Bugfix] Fix Heroic coming to the front everytime a game was stopped.
- [Bugfix] Fix Desktop shortcuts not being created when the DE had language different from English.
- [Bugfix] Fix some games showing false update information.
- [Bugfix | Linux] DXVK wasn't being uninstalled when toggling the DXVK install setting off.
- [Bugfix | Linux] Winecfg, winetricks, and 'run exe' weren't using the correct wine binary when using Proton.
- [Bugfix | Windows] Icon on the Heroic windows won't be shown correctly
- [Bugfix | Windows] Move install now working

## 1.10.3

### What's Changed

- [General] Added controls to reload, go back and forward on the Store and Wiki webviews;
- [Linux / MacOS] Improved Wine, Proton and Crossover Searching;
- [MacOS] Some unused settings were removed
- [Bugfix] Other small UI fixes;
- [Bugfix | MacOS] Fixed an issue on BigSur that was causing Heroic screen to become blank;

## 1.10.2

### What's Changed

- [General] Heroic will show Launch options for games that supports it. Eg: Ark.
- [General] Heroic will try to launch to launch the game even if offline and will also show an information if the game can run offline or not on the Game Page.
- [General] It's possible to provide an alternative legendary binary for Heroic to use.
- [Bugfix] Fixed an issue with games that have Selective Download not downloading the whole game.
- [Bugfix] Fixed an issue where the integrated store wasn't opening the login popup.
- [Bugfix] Other small fixes and translations update.

## 1.10.1

### What's Changed

- [General] Heroic now can install components from games that have selective download. (Fortnite, CyberPunk, etc).
- [General] Now is possible to run the game using an alternative executable.
- [General] Heroic will list available DLCs and add a toggle to install/import all of them or no.
- [General] Heroic now will open the Epic Store and the Wiki on the main window instead of a separate one.
- [General] It's possible to check the download size and install size before installing the game.
- [General] Some visual fixes and improvements.
- [General] Updated Electron to version 15.1.
- [General] Updated Legendary to version 0.20.14.
- [Linux] Added Options to enable or disable Esync/Fsync.
- [Linux / MacOS] Heroic will now check for available Crossover bottle and select the right wine binary.
- [Bugfix] Fix Heroic not checking available space before installing a game.
- [Bugfix] Fix Heroic not launching a game when skipping an update available.
- [Bugfix] Fix Save folder on Windows missing a `backslash`
- [Bugfix] Fixed card image with wrong size.
- [Bugfix] Fix the Return button that was not clickable sometimes.
- [Bugfix] Other minor fixes and improvements.
- [i18n] Added Japanese Language.
- [i18n] Other translations updates and fixes.

## 1.9.3

### What's Changed

- [Bugfix] Fixed Update game from context menu not working.
- [Bugfix] Fixed Update icon misplaced on game card.
- [Bugfix] Fixed (probably) rare issue that could cause a Heroic to show only a blank screen when trying to load games from cache.
- [i18n] Added Korean, Croatian and Traditional Chinese languages.
- [i18n] Other translations updates and fixes.

## 1.9.2

### What's Changed

- [Bugfix] Fixes a bug where a game wasn't shown as installed after finishing the installation.
- [Bugfix] Changes default and minimal Heroic window size to acomodate lower resolutions.
- [Bugfix] Fixed a small bug where the return button on settings were leading to the Game page instead of the Library when coming from there.

## 1.9.1

### What's Changed

- [General] Added a Context Menu to the Gamecard on right click with common functions like Install, Launch, Update, Uninstall, etc.
- [General] Changed the Gamecard UI again to the old style with hidden buttons.
- [Bugfix] Fixed a bug that the cached library would not load correctly leading to a Blank Screen.
- [Bugfix] Other small UI fixes and inconsistencies.
- [Bugfix | MacOS] Fixed Big Icon tray.

## 1.9.0

### What's Changed

- [General] Improved Heroic performance by caching library information and making requests in background. Making Heroic opening almost instantly and navigation more responsive.
- [General] Added Play time tracker, nice to know how long you've been playing a game :P
- [General] Remade Login Screen according to new design.
- [General] When clicking install from the library, Heroic will show a window with the options to install or import the game.
- [General] Added better quality Tray Icons.
- [General] Added option to start Heroic minimized.
- [General] Changed main theme to shades of blue.
- [General] Changed sevel UI elements like the Gamecard that now always shows the title, install, settings and play buttons.
- [General] Changed the filter to be a list since it was growing in size.
- [General] Changed the position of the search bar to the header instead of the navbar.
- [General] Its not necessary to restart Heroic anymore after changing the Tray Icon color.
- [General] Several functions were refactored to improve Heroics performance and stability.
- [General] Running Heroic from terminal should have even more logs now, great to debug.
- [General] Removed the ability to downloads several games at the same time since this was causing some of them to appear as not installed (will evolve to a Queue at some point).
- [General] Moved some settings from General to Other.
- [Linux] Added FSR Hack toggle and Sharpness strength to Wine settings (needs support in wine).
- [Linux] Added resizable bar toggle to Wine settings (needs support in wine and NVIDIA RTX to work).
- [Linux / MacOS]: Added Wine and Prefix information on the game page.
- [Bugfix] Fixed a small bug where the search bar was not keeping the correct state.
- [Bugfix] Fixed some game info caching that wasn't working.
- [Bugfix] Fixed a bug where the game information cache wasn't being updated after changing Heroic's language.
- [Bugfix | Windows] Fixed major bug that caused Heroic to not open on some configurations.
- [Bugfix | Windows] Fixed clicking on the settings icon when using list view going to the Wine settings.
- [Bugfix | Windows] Fixed default install path using wrong slashes.
- [i18n] Added Portuguese (Brazil), Català and Tamil

## 1.8.0

### What's Changed

- [Bugfix] Fix Shortcuts always being created on Linux despite the setting being on or off
- [Bugfix] Fix 'The Spectrun Retreat' game wasn't opening the game page.
- [Bugfix] Fix some shortcuts being created without proper icon.
- [Bugfix] Fix Sync Save folder with wrong slashes on Linux.
- [Bugfix] Fix Offline option not working.

## 1.8.0-rc2

### What's Changed

- [General] Added recent games on the tray icon and a filter on the library.
- [General] Added Discord RPC support (except Linux AppImages) thanks @TabulateJarl8
- [General] Submenu now is always visible on Game Page.
- [General] It's possible to update a game from the game page now by clicking on the update information instead of opening the settings like before.
- [General] Downloading Fortnite and Cyberpunk2077 still not possible but they now can be imported.
- [Linux] Added shortcuts on Desktop and Applications menu. By default, it will always create after installing a new game and removing it when uninstalling.
- [Linux] Added button to create shortcuts from the Game Page.
- [Linux] Improved Winetricks and Winecfg handlers and they should work now with proton 6.3+
- [Linux] Added `STEAM_COMPAT_CLIENT_INSTALL_PATH` variable when launching a game with proton since its needed from Proton versions 6.3+.
- [Linux] Improved Logging when running from the terminal. Thanks @dragonDScript and @Nocccer
- [Windows] It's now possible to choose the install folder.
- [Windows] Simplified Sync with Epic Games Store setting.
- [MacOS] Started officially distributing the binary as a DMG file.
- [MacOS] Hidden unnecessary settings.
- [MacOS] Heroic downloads ONLY WINDOWS GAMES, so it's recommended to have Crossover installer otherwise the games won't work.
- [Bugfix] Fixed a bug when a game needed repair before updating and the information got messed up.
- [Bugfix] Other minor Bugfixes and performance improvements.
- [Bugfix | Linux] Fixed save-sync folder when using Proton
- [Bugfix | Windows] Fixed the stop install button.
- [Bugfix | Windows] Fixed Verify and Repair function
- [i18n] Added Simplified Chinese language

## 1.8.0-rc1

### What's Changed

- [General] Initial Windows support with a few limitations compared with the Linux version
- [General] Better interface for Unreal Marketplace
- [General] Added error message if Python version is lower than 3.8 on Linux since Legendary won't work with it.
- [General] Added a warning message when the credentials have expired.
- [General] Better interface for Unreal Marketplace
- [General] Added error message if Python version is lower than 3.8 on Linux since Legendary won't work with it.
- [General] Added a warning message when the credentials have expired.
- [General] Updated Electron to version 13.1.0
- [General] Refactored several Backend and Frontend functions
- [General] A great part of the frontend now contains unit and integration tests, improving the code quality overall.
- [Bugfix] Fixed an error where the files weren't removing when canceling the install from gamecard.
- [Bugfix] Fixed installing on the wrong directory when not choosing a proper folder for install.
- [Bugfix] Fixed some cover resolution for some games Thanks @StefanLobbenmeier
- [i18n] Added Greek Language

## 1.7.0

### What's Changed

- [General] Heroic now will continue the download status from where it stopped instead of getting back from 0% everytime.
- [General] Added option to enable Nvidia Prime Render Offload on settings
- [General] Added a Wiki button to NavBar
- [General] Updated Electron to version 12, making it use less resources. In some cases almost 15% less RAM (from around 140MB to 115MB sometimes)
- [General] Removed some other dependencies that might give some better performance overall as well.
- [Bugfix] Fixed an old bug where big installations could be interrupted #195
- [Bugfix] Fixed another old bug where Heroic wasn't finding Steam Proton on Ubuntu and derivatives #359
- [Bugfix] Fixed missing Unreal Marketplace Assets introduced on 1.6.1 #367
