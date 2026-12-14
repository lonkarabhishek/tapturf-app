import AppIntents
import SwiftUI
import WidgetKit

// More TapTurf widgets (14 Dec 2026), each from data the app wrote into the shared App Group (src/lib/widgets.ts),
// real data only, with the time it was written so an old score never reads as live:
// Live score, Live auction, Streak, Player card, Games near you, This week, My turf (owners), Tap to toss,
// and Tools (pick your own four). Colours: forest green, cream, lilac and lime.

// MARK: - Reading

func readStored<T: Decodable>(_ key: String, as type: T.Type) -> T? {
  guard let raw = UserDefaults(suiteName: appGroup)?.string(forKey: key),
        let data = raw.data(using: .utf8) else { return nil }
  return try? JSONDecoder().decode(T.self, from: data)
}

func msDate(_ ms: Double) -> Date { Date(timeIntervalSince1970: ms / 1000) }

func clockLine(_ ms: Double) -> String {
  let d = msDate(ms)
  let f = DateFormatter()
  f.timeZone = TimeZone(identifier: "Asia/Kolkata")
  f.dateFormat = Calendar.current.isDateInToday(d) ? "'Today' h:mm a" : (Calendar.current.isDateInTomorrow(d) ? "'Tomorrow' h:mm a" : "EEE d MMM, h:mm a")
  return f.string(from: d)
}

struct Kicker: View {
  let text: String
  var body: some View {
    Text(text.uppercased()).font(.system(size: 10, weight: .bold)).foregroundColor(Color("ttGreen"))
  }
}

struct EmptyCard: View {
  let kicker: String
  let title: String
  let hint: String
  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Kicker(text: kicker)
      Text(title).font(.system(size: 15, weight: .heavy)).foregroundColor(Color("ttInk")).lineLimit(2)
      Spacer(minLength: 0)
      Text(hint).font(.system(size: 11, weight: .semibold)).foregroundColor(Color("ttDim")).lineLimit(2)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }
}

struct UpdatedLine: View {
  let at: Double
  var body: some View {
    HStack(spacing: 3) {
      Text("Updated").font(.system(size: 9)).foregroundColor(Color("ttDim"))
      Text(msDate(at), style: .relative).font(.system(size: 9)).foregroundColor(Color("ttDim"))
      Text("ago").font(.system(size: 9)).foregroundColor(Color("ttDim"))
    }
    .lineLimit(1)
  }
}

// One provider for every widget that shows what the app wrote: read now, look again in 30 minutes
// (the app also reloads the widgets whenever it writes).

struct StoredEntry<T>: TimelineEntry {
  let date: Date
  let value: T?
}

struct StoredProvider<T: Decodable>: TimelineProvider {
  let key: String
  let sample: T?
  func placeholder(in context: Context) -> StoredEntry<T> { StoredEntry(date: Date(), value: sample) }
  func getSnapshot(in context: Context, completion: @escaping (StoredEntry<T>) -> Void) {
    let v = readStored(key, as: T.self)
    completion(StoredEntry(date: Date(), value: v ?? (context.isPreview ? sample : nil)))
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<StoredEntry<T>>) -> Void) {
    completion(Timeline(entries: [StoredEntry(date: Date(), value: readStored(key, as: T.self))], policy: .after(Date().addingTimeInterval(1800))))
  }
}

// MARK: - Live score

struct LiveData: Codable {
  let code: String
  let title: String
  let line: String
  let detail: String
  let balls: [String]
  let live: Bool
  let at: Double
}

struct BallDot: View {
  let chip: String
  var body: some View {
    let wicket = chip.hasPrefix("W")
    let boundary = chip == "4" || chip == "6"
    Text(chip == "." ? "0" : chip)
      .font(.system(size: 10, weight: .bold))
      .foregroundColor(wicket || boundary ? Color("ttBg") : Color("ttInk"))
      .frame(minWidth: 20, minHeight: 20)
      .background(Circle().fill(wicket ? Color("ttLilac") : (boundary ? Color("ttGreen") : Color("ttTile"))))
  }
}

struct LiveScoreView: View {
  @Environment(\.widgetFamily) var family
  let entry: StoredEntry<LiveData>
  var body: some View {
    Group {
      if let m = entry.value {
        VStack(alignment: .leading, spacing: 4) {
          HStack {
            Kicker(text: m.live ? "Live score" : "Last score")
            Spacer(minLength: 0)
            if m.live { Circle().fill(Color("ttLilac")).frame(width: 7, height: 7) }
          }
          Text(m.title).font(.system(size: 12, weight: .semibold)).foregroundColor(Color("ttDim")).lineLimit(1)
          Text(m.line).font(.system(size: family == .systemSmall ? 15 : 18, weight: .heavy)).foregroundColor(Color("ttInk")).lineLimit(2).minimumScaleFactor(0.8)
          if !m.detail.isEmpty {
            Text(m.detail).font(.system(size: 11, weight: .semibold)).foregroundColor(Color("ttCream")).lineLimit(1)
          }
          Spacer(minLength: 0)
          if family != .systemSmall && !m.balls.isEmpty {
            HStack(spacing: 4) { ForEach(Array(m.balls.enumerated()), id: \.offset) { _, b in BallDot(chip: b) } }
          }
          UpdatedLine(at: m.at)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      } else {
        EmptyCard(kicker: "Live score", title: "No match followed yet", hint: "Open a live score in TapTurf and it shows here.")
      }
    }
    .widgetURL(URL(string: entry.value.map { "tapturf://live/\($0.code)" } ?? "tapturf://live")!)
    .containerBackground(for: .widget) { Color("ttBg") }
  }
}

struct LiveScoreWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "LiveScore", provider: StoredProvider<LiveData>(key: "liveMatch", sample: LiveData(code: "", title: "Titans v Strikers", line: "Titans 86/3 (7.2)", detail: "Need 40 off 22 balls", balls: ["1", "4", ".", "W", "2", "6"], live: true, at: Date().timeIntervalSince1970 * 1000))) { entry in
      LiveScoreView(entry: entry)
    }
    .configurationDisplayName("Live score")
    .description("The match you last followed: the score, the chase and the last balls.")
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}

// MARK: - Live auction

struct AuctionData: Codable {
  let code: String
  let name: String
  let status: String
  let player: String?
  let bid: String?
  let leader: String?
  let sold: Int
  let total: Int
  let endsAt: Double?
  let at: Double
}

struct AuctionView: View {
  @Environment(\.widgetFamily) var family
  let entry: StoredEntry<AuctionData>
  var body: some View {
    Group {
      if let a = entry.value {
        VStack(alignment: .leading, spacing: 4) {
          HStack {
            Kicker(text: a.status)
            Spacer(minLength: 0)
            Text("\(a.sold)/\(a.total) sold").font(.system(size: 10, weight: .bold)).foregroundColor(Color("ttDim"))
          }
          Text(a.name).font(.system(size: 12, weight: .semibold)).foregroundColor(Color("ttDim")).lineLimit(1)
          if let p = a.player {
            Text(p).font(.system(size: 17, weight: .heavy)).foregroundColor(Color("ttInk")).lineLimit(1).minimumScaleFactor(0.8)
            if let b = a.bid { Text(b).font(.system(size: 15, weight: .heavy)).foregroundColor(Color("ttGreen")).lineLimit(1) }
            if let l = a.leader { Text("\(l) lead").font(.system(size: 11, weight: .semibold)).foregroundColor(Color("ttCream")).lineLimit(1) }
          } else {
            Text("Next player coming up").font(.system(size: 15, weight: .heavy)).foregroundColor(Color("ttInk")).lineLimit(2)
          }
          Spacer(minLength: 0)
          UpdatedLine(at: a.at)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      } else {
        EmptyCard(kicker: "Live auction", title: "No auction followed yet", hint: "Open an auction in TapTurf and it shows here.")
      }
    }
    .widgetURL(URL(string: entry.value.map { "tapturf://auction/\($0.code)" } ?? "tapturf://auctions")!)
    .containerBackground(for: .widget) { Color("ttBg") }
  }
}

struct AuctionWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "LiveAuction", provider: StoredProvider<AuctionData>(key: "auction", sample: AuctionData(code: "", name: "Premier League auction", status: "Live", player: "Rahul S", bid: "₹4,500", leader: "Titans", sold: 12, total: 40, endsAt: nil, at: Date().timeIntervalSince1970 * 1000))) { entry in
      AuctionView(entry: entry)
    }
    .configurationDisplayName("Live auction")
    .description("The auction you last followed: who is up, the bid and who leads.")
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}

// MARK: - Player card and Streak

struct StreakData: Codable {
  let current: Int
  let best: Int
  let thisWeek: Bool
  let weeks: [Bool]
}

struct PlayerData: Codable {
  let name: String
  let username: String?
  let games: Int
  let people: Int
  let medals: Int
  let streak: StreakData?
  let at: Double
}

let samplePlayer = PlayerData(name: "Asha Rao", username: "asha", games: 24, people: 31, medals: 7, streak: StreakData(current: 4, best: 6, thisWeek: true, weeks: [false, true, true, false, true, true, true, true]), at: Date().timeIntervalSince1970 * 1000)

struct Stat: View {
  let value: Int
  let label: String
  var body: some View {
    VStack(spacing: 1) {
      Text("\(value)").font(.system(size: 18, weight: .heavy)).foregroundColor(Color("ttInk"))
      Text(label).font(.system(size: 9, weight: .semibold)).foregroundColor(Color("ttDim"))
    }
    .frame(maxWidth: .infinity)
  }
}

func initials(_ name: String) -> String {
  name.split(separator: " ").prefix(2).compactMap { $0.first.map(String.init) }.joined().uppercased()
}

struct PlayerCardView: View {
  let entry: StoredEntry<PlayerData>
  var body: some View {
    Group {
      if let p = entry.value {
        VStack(alignment: .leading, spacing: 8) {
          HStack(spacing: 8) {
            Text(initials(p.name)).font(.system(size: 14, weight: .heavy)).foregroundColor(Color("ttBg"))
              .frame(width: 36, height: 36).background(Circle().fill(Color("ttCream")))
            VStack(alignment: .leading, spacing: 0) {
              Text(p.name).font(.system(size: 15, weight: .heavy)).foregroundColor(Color("ttInk")).lineLimit(1)
              if let u = p.username { Text("@\(u)").font(.system(size: 11)).foregroundColor(Color("ttDim")).lineLimit(1) }
            }
          }
          Spacer(minLength: 0)
          HStack(spacing: 4) {
            Stat(value: p.games, label: "Games")
            Stat(value: p.people, label: "Turfers")
            Stat(value: p.medals, label: "Medals")
          }
          .padding(.vertical, 6)
          .background(RoundedRectangle(cornerRadius: 12).fill(Color("ttTile")))
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      } else {
        EmptyCard(kicker: "Player card", title: "Sign in to see your card", hint: "Your games, Turfers and medals.")
      }
    }
    .widgetURL(URL(string: entry.value?.username.map { "tapturf://u/\($0)" } ?? "tapturf://me")!)
    .containerBackground(for: .widget) { Color("ttBg") }
  }
}

struct PlayerCardWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "PlayerCard", provider: StoredProvider<PlayerData>(key: "player", sample: samplePlayer)) { entry in
      PlayerCardView(entry: entry)
    }
    .configurationDisplayName("Player card")
    .description("Your games, Turfers and medals.")
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}

struct StreakView: View {
  @Environment(\.widgetFamily) var family
  let entry: StoredEntry<PlayerData>
  var body: some View {
    Group {
      if let p = entry.value {
        let s = p.streak
        let weeks = Array((s?.weeks ?? []).suffix(8))
        VStack(alignment: .leading, spacing: 4) {
          Kicker(text: "Weekly streak")
          HStack(alignment: .firstTextBaseline, spacing: 4) {
            Text("\(s?.current ?? 0)").font(.system(size: 30, weight: .heavy)).foregroundColor(Color("ttInk"))
            Text((s?.current ?? 0) == 1 ? "week" : "weeks").font(.system(size: 13, weight: .bold)).foregroundColor(Color("ttDim"))
          }
          Text((s?.thisWeek ?? false) ? "Played this week" : "Play this week to keep it").font(.system(size: 11, weight: .semibold)).foregroundColor(Color("ttCream")).lineLimit(1)
          Spacer(minLength: 0)
          HStack(alignment: .bottom, spacing: 4) {
            ForEach(Array(weeks.enumerated()), id: \.offset) { i, played in
              RoundedRectangle(cornerRadius: 3)
                .fill(played ? (i == weeks.count - 1 ? Color("ttLilac") : Color("ttGreen")) : Color("ttTile"))
                .frame(height: played ? 22 : 8)
            }
          }
          .frame(height: 24, alignment: .bottom)
          if family != .systemSmall {
            Text("Best \(s?.best ?? 0) weeks · \(p.games) games played").font(.system(size: 10)).foregroundColor(Color("ttDim")).lineLimit(1)
          }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      } else {
        EmptyCard(kicker: "Weekly streak", title: "Sign in to track your streak", hint: "Play once a week to build it.")
      }
    }
    .widgetURL(URL(string: "tapturf://passport")!)
    .containerBackground(for: .widget) { Color("ttBg") }
  }
}

struct StreakWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "Streak", provider: StoredProvider<PlayerData>(key: "player", sample: samplePlayer)) { entry in
      StreakView(entry: entry)
    }
    .configurationDisplayName("Sporting streak")
    .description("Your weekly streak and the last 8 weeks.")
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}

// MARK: - Games near you

struct NearbyGame: Codable {
  let id: String
  let title: String
  let startsAt: Double
  let venue: String
  let left: Int
}

struct NearbyData: Codable {
  let place: String
  let games: [NearbyGame]
  let at: Double
  enum CodingKeys: String, CodingKey {
    case place = "where"
    case games
    case at
  }
}

struct NearbyView: View {
  @Environment(\.widgetFamily) var family
  let entry: StoredEntry<NearbyData>
  var body: some View {
    Group {
      if let n = entry.value, !n.games.isEmpty {
        VStack(alignment: .leading, spacing: 5) {
          Kicker(text: "Games you can join")
          ForEach(Array(n.games.prefix(family == .systemLarge ? 3 : 2).enumerated()), id: \.offset) { _, g in
            Link(destination: URL(string: "tapturf://game/\(g.id)")!) {
              HStack(spacing: 6) {
                VStack(alignment: .leading, spacing: 0) {
                  Text(g.title).font(.system(size: 13, weight: .heavy)).foregroundColor(Color("ttInk")).lineLimit(1)
                  Text("\(clockLine(g.startsAt)) · \(g.venue)").font(.system(size: 10)).foregroundColor(Color("ttDim")).lineLimit(1)
                }
                Spacer(minLength: 4)
                Text(g.left == 1 ? "1 spot" : "\(g.left) spots").font(.system(size: 10, weight: .bold)).foregroundColor(Color("ttBg"))
                  .padding(.horizontal, 6).padding(.vertical, 3).background(Capsule().fill(Color("ttGreen")))
              }
            }
          }
          Spacer(minLength: 0)
          UpdatedLine(at: n.at)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      } else {
        EmptyCard(kicker: "Games you can join", title: "No open games right now", hint: "Tap to see games, or host one.")
      }
    }
    .widgetURL(URL(string: "tapturf://games")!)
    .containerBackground(for: .widget) { Color("ttBg") }
  }
}

struct NearbyWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "GamesNearYou", provider: StoredProvider<NearbyData>(key: "nearby", sample: NearbyData(place: "on TapTurf", games: [NearbyGame(id: "", title: "Box Cricket", startsAt: Date().addingTimeInterval(7200).timeIntervalSince1970 * 1000, venue: "Kings Turf", left: 3), NearbyGame(id: "", title: "Football", startsAt: Date().addingTimeInterval(90000).timeIntervalSince1970 * 1000, venue: "Arena 7", left: 5)], at: Date().timeIntervalSince1970 * 1000))) { entry in
      NearbyView(entry: entry)
    }
    .configurationDisplayName("Games near you")
    .description("Open games with spots left, as Home lists them.")
    .supportedFamilies([.systemMedium, .systemLarge])
  }
}

// MARK: - This week (your games in the next 7 days)

struct WeekGame: Codable {
  let id: String
  let title: String
  let startsAt: Double
  let venue: String
  let hosting: Bool
}

struct WeekHolder: Codable {
  let week: [WeekGame]?
}

struct WeekView: View {
  let entry: StoredEntry<WeekHolder>
  var body: some View {
    let games = entry.value?.week ?? []
    Group {
      if !games.isEmpty {
        VStack(alignment: .leading, spacing: 5) {
          Kicker(text: "This week")
          ForEach(Array(games.prefix(4).enumerated()), id: \.offset) { _, g in
            Link(destination: URL(string: "tapturf://game/\(g.id)")!) {
              HStack(spacing: 6) {
                RoundedRectangle(cornerRadius: 2).fill(g.hosting ? Color("ttLilac") : Color("ttGreen")).frame(width: 4, height: 26)
                VStack(alignment: .leading, spacing: 0) {
                  Text(g.title).font(.system(size: 13, weight: .heavy)).foregroundColor(Color("ttInk")).lineLimit(1)
                  Text("\(clockLine(g.startsAt))\(g.venue.isEmpty ? "" : " · \(g.venue)")").font(.system(size: 10)).foregroundColor(Color("ttDim")).lineLimit(1)
                }
                Spacer(minLength: 0)
                if g.hosting { Text("You host").font(.system(size: 9, weight: .bold)).foregroundColor(Color("ttLilac")) }
              }
            }
          }
          Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      } else {
        EmptyCard(kicker: "This week", title: "No games this week", hint: "Tap to find one near you.")
      }
    }
    .widgetURL(URL(string: "tapturf://calendar")!)
    .containerBackground(for: .widget) { Color("ttBg") }
  }
}

struct WeekWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "ThisWeek", provider: StoredProvider<WeekHolder>(key: "nextGame", sample: WeekHolder(week: [WeekGame(id: "", title: "Football", startsAt: Date().addingTimeInterval(7200).timeIntervalSince1970 * 1000, venue: "Kings Turf", hosting: true)]))) { entry in
      WeekView(entry: entry)
    }
    .configurationDisplayName("This week")
    .description("Your games in the next 7 days.")
    .supportedFamilies([.systemMedium, .systemLarge])
  }
}

// MARK: - My turf (approved owners and managers only)

struct OwnerData: Codable {
  let turf: String
  let days: Int
  let views: Int
  let calls: Int
  let whatsapp: Int
  let at: Double
}

struct OwnerView: View {
  let entry: StoredEntry<OwnerData>
  var body: some View {
    Group {
      if let o = entry.value {
        VStack(alignment: .leading, spacing: 6) {
          Kicker(text: "My turf · \(o.days) days")
          Text(o.turf).font(.system(size: 14, weight: .heavy)).foregroundColor(Color("ttInk")).lineLimit(1)
          Spacer(minLength: 0)
          HStack(spacing: 4) {
            Stat(value: o.views, label: "Page views")
            Stat(value: o.calls, label: "Call taps")
            Stat(value: o.whatsapp, label: "WhatsApp taps")
          }
          .padding(.vertical, 6)
          .background(RoundedRectangle(cornerRadius: 12).fill(Color("ttTile")))
          UpdatedLine(at: o.at)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      } else {
        EmptyCard(kicker: "My turf", title: "For turf owners", hint: "Open Manage in TapTurf to see your page's numbers here.")
      }
    }
    .widgetURL(URL(string: "tapturf://")!)
    .containerBackground(for: .widget) { Color("ttBg") }
  }
}

struct OwnerWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "MyTurf", provider: StoredProvider<OwnerData>(key: "owner", sample: OwnerData(turf: "Kings Turf", days: 7, views: 312, calls: 24, whatsapp: 41, at: Date().timeIntervalSince1970 * 1000))) { entry in
      OwnerView(entry: entry)
    }
    .configurationDisplayName("My turf")
    .description("For turf owners: page views and Call and WhatsApp taps on your TapTurf page.")
    .supportedFamilies([.systemMedium])
  }
}

// MARK: - Tap to toss (an interactive widget: the toss happens on the home screen)

struct TossIntent: AppIntent {
  static var title: LocalizedStringResource = "Toss a coin"
  func perform() async throws -> some IntentResult {
    let d = UserDefaults(suiteName: appGroup)
    d?.set(Bool.random() ? "Heads" : "Tails", forKey: "tossResult")
    d?.set(Date().timeIntervalSince1970, forKey: "tossAt")
    return .result()
  }
}

struct TossEntry: TimelineEntry {
  let date: Date
  let result: String?
  let at: Date?
}

struct TossProvider: TimelineProvider {
  func read() -> TossEntry {
    let d = UserDefaults(suiteName: appGroup)
    let at = d?.double(forKey: "tossAt") ?? 0
    return TossEntry(date: Date(), result: d?.string(forKey: "tossResult"), at: at > 0 ? Date(timeIntervalSince1970: at) : nil)
  }
  func placeholder(in context: Context) -> TossEntry { TossEntry(date: Date(), result: "Heads", at: Date()) }
  func getSnapshot(in context: Context, completion: @escaping (TossEntry) -> Void) { completion(read()) }
  func getTimeline(in context: Context, completion: @escaping (Timeline<TossEntry>) -> Void) {
    completion(Timeline(entries: [read()], policy: .never))
  }
}

struct TossView: View {
  let entry: TossEntry
  var body: some View {
    VStack(spacing: 6) {
      Kicker(text: "Tap to toss")
      Button(intent: TossIntent()) {
        Text(entry.result ?? "Toss")
          .font(.system(size: 17, weight: .heavy))
          .foregroundColor(Color("ttBg"))
          .frame(width: 84, height: 84)
          .background(Circle().fill(Color("ttCream")))
          .overlay(Circle().stroke(Color("ttGreen"), lineWidth: 3))
      }
      .buttonStyle(.plain)
      if let at = entry.at {
        Text(at, style: .time).font(.system(size: 10)).foregroundColor(Color("ttDim"))
      } else {
        Text("Tap the coin").font(.system(size: 10)).foregroundColor(Color("ttDim"))
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .containerBackground(for: .widget) { Color("ttBg") }
  }
}

struct TossWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "TapToss", provider: TossProvider()) { entry in
      TossView(entry: entry)
    }
    .configurationDisplayName("Tap to toss")
    .description("Toss a coin right on your home screen.")
    .supportedFamilies([.systemSmall])
  }
}

// MARK: - Tools: pick your own four

enum ToolChoice: String, AppEnum {
  case toss, scorer, umpire, teams, board, split, turfs, games

  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Tool"
  static var caseDisplayRepresentations: [ToolChoice: DisplayRepresentation] = [
    .toss: "Toss",
    .scorer: "Cricket scorer",
    .umpire: "Umpire counter",
    .teams: "Team generator",
    .board: "Scoreboard",
    .split: "Expense splitter",
    .turfs: "Find a turf",
    .games: "Games",
  ]

  var label: String {
    switch self {
    case .toss: return "Toss"
    case .scorer: return "Scorer"
    case .umpire: return "Umpire"
    case .teams: return "Teams"
    case .board: return "Board"
    case .split: return "Split"
    case .turfs: return "Turfs"
    case .games: return "Games"
    }
  }

  var symbol: String {
    switch self {
    case .toss: return "circle.lefthalf.filled"
    case .scorer: return "list.number"
    case .umpire: return "hand.raised.fill"
    case .teams: return "person.2.fill"
    case .board: return "rectangle.split.2x1.fill"
    case .split: return "indianrupeesign.circle.fill"
    case .turfs: return "mappin.and.ellipse"
    case .games: return "person.3.fill"
    }
  }

  var url: String {
    switch self {
    case .toss: return "tapturf://tools/cricket-toss"
    case .scorer: return "tapturf://tools/cricket-scorer"
    case .umpire: return "tapturf://tools/umpire-counter"
    case .teams: return "tapturf://tools/team-generator"
    case .board: return "tapturf://tools/sport-scoreboard"
    case .split: return "tapturf://tools/expense-splitter"
    case .turfs: return "tapturf://turf-search"
    case .games: return "tapturf://games"
    }
  }
}

struct ToolsIntent: WidgetConfigurationIntent {
  static var title: LocalizedStringResource = "Choose your tools"
  static var description = IntentDescription("Pick the four tools this widget opens.")

  @Parameter(title: "First", default: .toss) var first: ToolChoice
  @Parameter(title: "Second", default: .scorer) var second: ToolChoice
  @Parameter(title: "Third", default: .umpire) var third: ToolChoice
  @Parameter(title: "Fourth", default: .teams) var fourth: ToolChoice
}

struct PickedToolsEntry: TimelineEntry {
  let date: Date
  let tools: [ToolChoice]
}

struct PickedToolsProvider: AppIntentTimelineProvider {
  func placeholder(in context: Context) -> PickedToolsEntry { PickedToolsEntry(date: Date(), tools: [.toss, .scorer, .umpire, .teams]) }
  func snapshot(for configuration: ToolsIntent, in context: Context) async -> PickedToolsEntry {
    PickedToolsEntry(date: Date(), tools: [configuration.first, configuration.second, configuration.third, configuration.fourth])
  }
  func timeline(for configuration: ToolsIntent, in context: Context) async -> Timeline<PickedToolsEntry> {
    Timeline(entries: [PickedToolsEntry(date: Date(), tools: [configuration.first, configuration.second, configuration.third, configuration.fourth])], policy: .never)
  }
}

struct PickedToolsView: View {
  @Environment(\.widgetFamily) var family
  let entry: PickedToolsEntry
  var body: some View {
    Group {
      if family == .systemSmall {
        VStack(spacing: 8) {
          HStack(spacing: 8) {
            ToolButton(title: entry.tools[0].label, symbol: entry.tools[0].symbol, url: entry.tools[0].url)
            ToolButton(title: entry.tools[1].label, symbol: entry.tools[1].symbol, url: entry.tools[1].url)
          }
          HStack(spacing: 8) {
            ToolButton(title: entry.tools[2].label, symbol: entry.tools[2].symbol, url: entry.tools[2].url)
            ToolButton(title: entry.tools[3].label, symbol: entry.tools[3].symbol, url: entry.tools[3].url)
          }
        }
      } else {
        HStack(spacing: 8) {
          ForEach(Array(entry.tools.enumerated()), id: \.offset) { _, t in
            ToolButton(title: t.label, symbol: t.symbol, url: t.url)
          }
        }
      }
    }
    .containerBackground(for: .widget) { Color("ttBg") }
  }
}

struct PickedToolsWidget: Widget {
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: "PickedTools", intent: ToolsIntent.self, provider: PickedToolsProvider()) { entry in
      PickedToolsView(entry: entry)
    }
    .configurationDisplayName("Tools")
    .description("Four tools of your choice, one tap each. Touch and hold to change them.")
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}
