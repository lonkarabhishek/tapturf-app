import SwiftUI
import WidgetKit

// TapTurf widgets: My next game (home and lock screen) and Quick tools (home screen); the rest are in more.swift.
// The app writes the next game as JSON into the shared App Group (src/lib/widgets.ts, key "nextGame").

let appGroup = "group.in.tapturf.app"

struct NextGame: Codable {
  let id: String
  let title: String
  let sport: String
  let startsAt: Double  // ms since 1970
  let venue: String
  let players: Int
  let max: Int
  let hosting: Bool
}

func readNextGame() -> NextGame? {
  guard let raw = UserDefaults(suiteName: appGroup)?.string(forKey: "nextGame"),
        let data = raw.data(using: .utf8),
        let game = try? JSONDecoder().decode(NextGame.self, from: data) else { return nil }
  // A game that started more than 2 hours ago is over for the widget.
  if Date(timeIntervalSince1970: game.startsAt / 1000).addingTimeInterval(2 * 3600) < Date() { return nil }
  return game
}

struct GameEntry: TimelineEntry {
  let date: Date
  let game: NextGame?
}

struct GameProvider: TimelineProvider {
  func placeholder(in context: Context) -> GameEntry {
    GameEntry(date: Date(), game: NextGame(id: "", title: "Football", sport: "football", startsAt: Date().addingTimeInterval(3 * 3600).timeIntervalSince1970 * 1000, venue: "Kings Turf", players: 8, max: 10, hosting: false))
  }
  func getSnapshot(in context: Context, completion: @escaping (GameEntry) -> Void) {
    completion(context.isPreview ? placeholder(in: context) : GameEntry(date: Date(), game: readNextGame()))
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<GameEntry>) -> Void) {
    let game = readNextGame()
    let now = Date()
    // Look again after the game (it drops off) or in an hour; the app also reloads it whenever it changes.
    var next = now.addingTimeInterval(3600)
    if let g = game {
      let end = Date(timeIntervalSince1970: g.startsAt / 1000).addingTimeInterval(2 * 3600)
      if end > now && end < next { next = end }
    }
    completion(Timeline(entries: [GameEntry(date: now, game: game)], policy: .after(next)))
  }
}

func gameURL(_ g: NextGame?) -> URL {
  if let g = g, !g.id.isEmpty, let u = URL(string: "tapturf://game/\(g.id)") { return u }
  return URL(string: "tapturf://games")!
}

func startLine(_ g: NextGame) -> String {
  let d = Date(timeIntervalSince1970: g.startsAt / 1000)
  let f = DateFormatter()
  f.timeZone = TimeZone(identifier: "Asia/Kolkata")
  f.dateFormat = Calendar.current.isDateInToday(d) ? "'Today,' h:mm a" : (Calendar.current.isDateInTomorrow(d) ? "'Tomorrow,' h:mm a" : "EEE d MMM, h:mm a")
  return f.string(from: d)
}

struct NextGameView: View {
  @Environment(\.widgetFamily) var family
  let entry: GameEntry

  var body: some View {
    Group {
      switch family {
      case .accessoryInline:
        if let g = entry.game {
          Text("\(g.title) · \(startLine(g))")
        } else {
          Text("No game coming up")
        }
      case .accessoryRectangular:
        if let g = entry.game {
          VStack(alignment: .leading, spacing: 1) {
            Text(g.title).font(.headline).lineLimit(1)
            Text(Date(timeIntervalSince1970: g.startsAt / 1000), style: .relative).font(.caption).lineLimit(1)
            Text(g.venue).font(.caption2).lineLimit(1)
          }
        } else {
          VStack(alignment: .leading) {
            Text("TapTurf").font(.headline)
            Text("No game coming up").font(.caption)
          }
        }
      case .accessoryCircular:
        if let g = entry.game {
          VStack(spacing: 0) {
            Text("\(g.players)/\(g.max)").font(.headline)
            Text("in").font(.caption2)
          }
        } else {
          Image(systemName: "sportscourt")
        }
      default:
        home
      }
    }
    .widgetURL(gameURL(entry.game))
    .containerBackground(for: .widget) { Color("ttBg") }
  }

  @ViewBuilder var home: some View {
    if let g = entry.game {
      VStack(alignment: .leading, spacing: 4) {
        Text(g.hosting ? "YOU HOST" : "NEXT GAME").font(.system(size: 10, weight: .bold)).foregroundColor(Color("ttGreen"))
        Text(g.title).font(.system(size: 17, weight: .heavy)).foregroundColor(Color("ttInk")).lineLimit(2)
        Text(startLine(g)).font(.system(size: 12, weight: .semibold)).foregroundColor(Color("ttDim")).lineLimit(1)
        Text(Date(timeIntervalSince1970: g.startsAt / 1000), style: .relative).font(.system(size: 12)).foregroundColor(Color("ttDim")).lineLimit(1)
        Spacer(minLength: 0)
        HStack {
          Text(g.venue).font(.system(size: 11)).foregroundColor(Color("ttDim")).lineLimit(1)
          Spacer(minLength: 4)
          Text("\(g.players)/\(g.max)").font(.system(size: 13, weight: .bold)).foregroundColor(Color("ttGreen"))
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    } else {
      VStack(alignment: .leading, spacing: 6) {
        Text("TAPTURF").font(.system(size: 10, weight: .bold)).foregroundColor(Color("ttGreen"))
        Text("No game coming up").font(.system(size: 16, weight: .heavy)).foregroundColor(Color("ttInk"))
        Spacer(minLength: 0)
        Text("Tap to find one").font(.system(size: 12, weight: .semibold)).foregroundColor(Color("ttDim"))
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
  }
}

struct NextGameWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "NextGame", provider: GameProvider()) { entry in
      NextGameView(entry: entry)
    }
    .configurationDisplayName("My next game")
    .description("Your next TapTurf game: when, where and how full.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline, .accessoryCircular])
  }
}

// Quick tools: big buttons into the app.

struct ToolsEntry: TimelineEntry { let date: Date }

struct ToolsProvider: TimelineProvider {
  func placeholder(in context: Context) -> ToolsEntry { ToolsEntry(date: Date()) }
  func getSnapshot(in context: Context, completion: @escaping (ToolsEntry) -> Void) { completion(ToolsEntry(date: Date())) }
  func getTimeline(in context: Context, completion: @escaping (Timeline<ToolsEntry>) -> Void) {
    completion(Timeline(entries: [ToolsEntry(date: Date())], policy: .never))
  }
}

struct ToolButton: View {
  let title: String
  let symbol: String
  let url: String
  var body: some View {
    Link(destination: URL(string: url)!) {
      VStack(spacing: 4) {
        Image(systemName: symbol).font(.system(size: 18, weight: .bold)).foregroundColor(Color("ttGreen"))
        Text(title).font(.system(size: 11, weight: .bold)).foregroundColor(Color("ttInk")).lineLimit(1).minimumScaleFactor(0.8)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background(RoundedRectangle(cornerRadius: 14).fill(Color("ttTile")))
    }
  }
}

struct QuickToolsView: View {
  @Environment(\.widgetFamily) var family
  let entry: ToolsEntry
  var body: some View {
    Group {
      if family == .systemMedium {
        HStack(spacing: 8) {
          ToolButton(title: "Toss", symbol: "circle.lefthalf.filled", url: "tapturf://tools/cricket-toss")
          ToolButton(title: "Score", symbol: "list.number", url: "tapturf://tools/cricket-scorer")
          ToolButton(title: "Find turf", symbol: "mappin.and.ellipse", url: "tapturf://turf-search")
          ToolButton(title: "Games", symbol: "person.3.fill", url: "tapturf://games")
        }
      } else {
        VStack(spacing: 8) {
          HStack(spacing: 8) {
            ToolButton(title: "Toss", symbol: "circle.lefthalf.filled", url: "tapturf://tools/cricket-toss")
            ToolButton(title: "Score", symbol: "list.number", url: "tapturf://tools/cricket-scorer")
          }
          HStack(spacing: 8) {
            ToolButton(title: "Find turf", symbol: "mappin.and.ellipse", url: "tapturf://turf-search")
            ToolButton(title: "Games", symbol: "person.3.fill", url: "tapturf://games")
          }
        }
      }
    }
    .containerBackground(for: .widget) { Color("ttBg") }
  }
}

struct QuickToolsWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "QuickTools", provider: ToolsProvider()) { entry in
      QuickToolsView(entry: entry)
    }
    .configurationDisplayName("Quick tools")
    .description("Toss, score a match, find a turf or a game, in one tap.")
    .supportedFamilies([.systemMedium])
  }
}

@main
struct TapTurfWidgets: WidgetBundle {
  var body: some Widget {
    NextGameWidget()
    QuickToolsWidget()
    LiveActivityWidget()
    MoreWidgets().body
  }
}

// A bundle holds at most 10 widgets, so the newer ones (more.swift) are their own group inside it.
struct MoreWidgets: WidgetBundle {
  var body: some Widget {
    PickedToolsWidget()
    LiveScoreWidget()
    AuctionWidget()
    StreakWidget()
    PlayerCardWidget()
    NearbyWidget()
    WeekWidget()
    TossWidget()
    OwnerWidget()
  }
}
