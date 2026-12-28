import Foundation

@main
struct ServerTests {
    static func expect(_ error: StartError, _ operation: () async throws -> Void) async throws {
        do {
            try await operation()
            fatalError("Expected \(error)")
        } catch let actual as StartError where actual == error {}
    }

    static func probe(v6: Bool = false, status: Int = 200, marker: String = "local-v1",
                      version: String? = "current",
                      type: String = "text/html; charset=utf-8") async throws -> Bool {
        try await Endpoint.check(version: "current") { url in
            if !v6 && url.absoluteString.contains("[::1]") { throw URLError(.cannotConnectToHost) }
            var headers = ["x-strom": marker, "Content-Type": type]
            headers["x-strom-version"] = version
            return HTTPURLResponse(url: url, statusCode: status, httpVersion: nil, headerFields: headers)!
        }
    }

    @MainActor
    static func main() async throws {
        precondition(Endpoint.origin.absoluteString == "http://localhost:5190")
        let empty = try await Endpoint.check(version: "current") { _ in throw URLError(.cannotConnectToHost) }
        let ready = try await probe()
        precondition(!empty && ready)
        try await expect(.occupied) { _ = try await probe(v6: true) }
        try await expect(.occupied) { _ = try await probe(marker: "other") }
        try await expect(.occupied) { _ = try await probe(marker: "other", version: nil) }
        try await expect(.outdated) { _ = try await probe(version: nil) }
        try await expect(.outdated) { _ = try await probe(version: "another") }
        try await expect(.occupied) { _ = try await probe(v6: true, version: nil) }
        try await expect(.occupied) { _ = try await probe(status: 302) }
        try await expect(.occupied) { _ = try await probe(status: 404) }
        try await expect(.occupied) { _ = try await probe(type: "application/json") }
        try await expect(.occupied) {
            _ = try await Endpoint.check(version: "current") { _ in throw URLError(.timedOut) }
        }

        // Every probe is a fake. The only process we launch runs a marker script without sockets.
        let root = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
        let old = root.appendingPathComponent("old-node").path
        let nodes = [old, CommandLine.arguments[2]]
        let server = Server()
        let expected = try Endpoint.version(of: root)
        precondition(expected == CommandLine.arguments[3])
        try await server.ensureRunning(in: root, nodes: []) { $0 == expected }
        server.stop()
        precondition(!server.ownsServer)
        try await expect(.occupied) {
            try await server.ensureRunning(in: root, nodes: nodes) { _ in throw StartError.occupied }
        }
        try await expect(.outdated) {
            try await server.ensureRunning(in: root, nodes: nodes) { _ in throw StartError.outdated }
        }
        precondition(!server.ownsServer)
        try await expect(.bundle) {
            try await server.ensureRunning(in: root.appendingPathComponent("missing"), nodes: nodes) { _ in false }
        }
        try await expect(.node) {
            try await server.ensureRunning(in: root, nodes: [old]) { _ in false }
        }

        let marker = root.appendingPathComponent("started")
        try await server.ensureRunning(in: root, nodes: nodes) { _ in
            FileManager.default.fileExists(atPath: marker.path)
        }
        precondition(server.ownsServer)
        try await server.ensureRunning(in: root, nodes: []) { $0 == expected }
        try await expect(.startup) {
            try await server.ensureRunning(in: root, nodes: nodes) { _ in false }
        }
        server.stop()
        for _ in 0..<40 where server.ownsServer { try await Task.sleep(nanoseconds: 50_000_000) }
        let output = try String(contentsOf: marker, encoding: .utf8)
        precondition(!server.ownsServer && output == "started,stopped")
        print("OK – Servererkennung, Node-Version, Start, Wiederverwendung und Beenden")
    }
}
