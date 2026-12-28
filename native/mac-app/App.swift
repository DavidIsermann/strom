import AppKit

@main
@MainActor
final class App: NSObject, NSApplicationDelegate, NSMenuDelegate {
    private let server = Server()
    private var item: NSStatusItem!
    private var opening = false
    private var lastOpen = Date.distantPast

    static func main() {
        let app = NSApplication.shared
        let delegate = App()
        app.delegate = delegate
        withExtendedLifetime(delegate) { app.run() }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        item.button?.image = NSImage(systemSymbolName: "bicycle", accessibilityDescription: "Strom")
        item.button?.toolTip = "Strom"
        let menu = NSMenu()
        menu.delegate = self
        menu.addItem(withTitle: say("In Chrome öffnen", "Open in Chrome"), action: #selector(openTraining), keyEquivalent: "").target = self
        menu.addItem(withTitle: say("Lizenzen und Kartendaten", "Licences and map data"), action: #selector(showLicenses), keyEquivalent: "").target = self
        menu.addItem(.separator())
        menu.addItem(withTitle: say("Strom beenden", "Quit Strom"), action: #selector(NSApp.terminate(_:)), keyEquivalent: "q")
        item.menu = menu
        openTraining()
    }

    func menuWillOpen(_ menu: NSMenu) {
        menu.items.last?.title = server.ownsServer
            ? say("Strom und Server beenden …", "Quit Strom and server …") : say("Strom beenden", "Quit Strom")
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if Date().timeIntervalSince(lastOpen) > 1 { openTraining() }
        return false
    }

    @objc private func openTraining() {
        guard !opening else { return }
        opening = true
        Task {
            defer { opening = false }
            do {
                let workspace = NSWorkspace.shared
                guard let chrome = workspace.urlForApplication(withBundleIdentifier: "com.google.Chrome")
                else { throw StartError.chrome }
                guard let resources = Bundle.main.resourceURL else { throw StartError.bundle }
                try await server.ensureRunning(in: resources)
                _ = try await workspace.open([Endpoint.origin], withApplicationAt: chrome,
                                             configuration: NSWorkspace.OpenConfiguration())
                lastOpen = Date()
            } catch {
                let alert = NSAlert()
                alert.messageText = say("Strom konnte das Training nicht öffnen.", "Strom could not open the training.")
                alert.informativeText = error.localizedDescription
                    + "\n\n" + say("Über das Fahrrad in der Menüleiste kannst du es erneut versuchen.",
                                       "You can try again through the bicycle in the menu bar.")
                NSApp.activate(ignoringOtherApps: true)
                alert.runModal()
            }
        }
    }

    @objc private func showLicenses() {
        guard let folder = Bundle.main.resourceURL?.appendingPathComponent("Lizenzen") else { return }
        NSWorkspace.shared.activateFileViewerSelecting([folder.appendingPathComponent("Lizenzen.html")])
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        guard server.ownsServer else { return .terminateNow }
        let alert = NSAlert()
        alert.alertStyle = .warning
        alert.messageText = say("Lokalen Strom-Server beenden?", "Quit the local Strom server?")
        alert.informativeText = say(
            "Speichere deine Fahrt zuerst in Chrome. Beim Beenden wird die Mac-Suche getrennt und Streckendaten lassen sich nicht mehr nachladen. Chrome bleibt geöffnet.",
            "Save your ride in Chrome first. Quitting disconnects the Mac search, and route data can no longer be loaded. Chrome stays open.")
        alert.addButton(withTitle: say("Weiterlaufen lassen", "Keep running"))
        alert.addButton(withTitle: say("Server beenden", "Quit server")).hasDestructiveAction = true
        NSApp.activate(ignoringOtherApps: true)
        return alert.runModal() == .alertSecondButtonReturn ? .terminateNow : .terminateCancel
    }

    func applicationWillTerminate(_ notification: Notification) {
        server.stop()
    }
}
