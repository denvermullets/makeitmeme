# Counts a Player's open Room pages. Subscribed only from a Player's own Room page (Spectators included);
# Turbo's streams channel has no hooks for this, so presence cannot ride on it. The page also asks it for a resync
# (see Room::Resync), which is sent back on this subscription alone.
class RoomPresenceChannel < ApplicationCable::Channel
  def subscribed
    @player = Room.live_by_code(params[:code])&.player_for(browser_token)
    return reject unless @player

    @player.connected!
  end

  def unsubscribed
    @player&.disconnected!
  end

  # `phase` is the phase the page is showing.
  def resync(data)
    player = Player.find_by(id: @player.id)
    streams = player ? Room::Resync.new(player).streams(shown_phase: data['phase']) : Room::Resync.reload
    transmit(streams) if streams
  end
end
