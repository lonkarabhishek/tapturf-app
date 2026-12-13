// From expo-live-activity 0.4.2 (Software Mansion, MIT License), ios-files/View+applyIfPresent.swift: the Live Activity's lock-screen and Dynamic Island layout, kept in TapTurf's one widget target.
import SwiftUI

extension View {
  @ViewBuilder
  func applyIfPresent<T>(_ value: T?, transform: (Self, T) -> some View) -> some View {
    if let value {
      transform(self, value)
    } else {
      self
    }
  }
}
