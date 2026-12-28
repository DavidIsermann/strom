import Foundation

struct Measurement {
    let name: String
    let service: Int
    let characteristic: Int

    static let ftms = Measurement(name: "FTMS", service: 0x1826, characteristic: 0x2ad2)
    static let cps = Measurement(name: "CPS", service: 0x1818, characteristic: 0x2a63)
    static let hrs = Measurement(name: "HRS", service: 0x180d, characteristic: 0x2a37)
}

enum SensorKind: String, Decodable {
    case trainer, heart

    var measurements: [Measurement] {
        self == .trainer ? [.ftms, .cps] : [.hrs]
    }

    var placeholder: String {
        self == .trainer ? "Trainer" : "Pulssensor"
    }

    // Some trainers only include a name in their scan response. Avoid generic
    // matches such as "Garmin", "Polar", "Watch" or "Bike".
    func matches(_ name: String) -> Bool {
        let token = name.uppercased().filter { $0.isLetter || $0.isNumber }
        let prefixes: [String]
        switch self {
        case .trainer:
            prefixes = [
                "VANRYSEL", "D100", "D500", "KICKR", "WAHOOKICKR", "TACX", "ZWIFTHUB",
                "ELITEDIRETO", "DIRETO", "ELITESUITO", "SUITO", "ELITEJUSTO", "JETBLACKVICTORY",
                "HOMETRAINER", "SMARTTRAINER", "FTMS", "CYCLINGPOWER",
            ]
        case .heart:
            prefixes = [
                "POLARH10", "POLARH9", "POLARH7", "POLAROH1", "POLARVERITYSENSE",
                "GARMINHRM", "HRM", "TICKR", "WAHOOTICKR", "WAHOOTRACKRHEARTRATE",
                "TRACKRHEARTRATE", "COOSPOH", "HEARTRATE", "PULSGURT",
            ]
        }
        return prefixes.contains { token.hasPrefix($0) }
    }
}
