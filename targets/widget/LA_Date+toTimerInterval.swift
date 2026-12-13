// From expo-live-activity 0.4.2 (Software Mansion, MIT License), ios-files/Date+toTimerInterval.swift: the Live Activity's lock-screen and Dynamic Island layout, kept in TapTurf's one widget target.
import SwiftUI

extension Date {
  static func toTimerInterval(miliseconds: Double) -> ClosedRange<Self> {
    now ... max(now, Date(timeIntervalSince1970: miliseconds / 1000))
  }
}
