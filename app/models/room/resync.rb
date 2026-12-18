# What one Player's Room page needs to catch up. Turbo streams have no replay: a page misses whatever was broadcast
# while its connection was down (a phone asleep, a network blip, a deploy) or before it had subscribed (the gap
# between rendering a page and its streams connecting). So the page asks for a resync whenever its streams
# (re)connect or it comes back on screen, and gets these Turbo Stream actions back on its presence subscription.
#
# `shown_phase` is the phase the page is showing. When it is not the Room's phase, the page missed a phase change and
# gets its whole screen. Otherwise only the parts that change without a phase change are re-sent (Players, gates,
# Packs, Captioning preset), never a whole screen: that would wipe a caption being typed or reset an open tab.
class Room::Resync
  def initialize(player)
    @player = player
    @room = player.room
  end

  # Turbo Stream HTML for the page, or nil when there is nothing to re-send.
  def streams(shown_phase:)
    actions = shown_phase.present? && shown_phase != room.phase ? [screen] : parts
    actions.compact.join.presence
  end

  # Sent when the page's Player is gone (kicked, or left in another tab): a reload lands it on the join form.
  def self.reload = '<turbo-stream action="refresh"></turbo-stream>'

  private

  attr_reader :player, :room

  def screen = replace('screen', 'rooms/screen', room:, player:, errors: nil)

  def parts
    return [] unless room.waiting? || room.scoreboard?

    [(players_list if room.waiting?),
     replace('captioning_preset', 'rooms/captioning_preset', room:, player:),
     replace('pack_list', 'rooms/pack_list', room:, player:),
     (replace(*room.start_gate, room:, player:) if room.start_gate)]
  end

  def players_list
    html = render(partial: 'players/player', collection: room.players.includes(:room).order(:joined_at, :id),
                  locals: { viewer: player })
    helpers.turbo_stream_action_tag(:update, target: 'players', template: html)
  end

  def replace(target, partial, **locals)
    helpers.turbo_stream_action_tag(:replace, target:, template: render(partial:, locals:))
  end

  def render(**) = ApplicationController.render(**)
  def helpers = ApplicationController.helpers
end
