# A Meme's vote closes early once every present eligible voter has voted. Eligible voters are the dealt-in
# Players other than the Meme's author; Spectators are never dealt in, and Away Players are not waited for
# (their missing Vote is scored as meh by Meme#score!, nothing is written for it).
# `vote_complete?` is one branch of Room::EarlyFinish#early_finish_due?. Once it holds, the Meme stays on screen for
# `vote_hold` more (`hold_vote!`) rather than cutting straight to the next one.
module Room::VoteEarlyClose
  extend ActiveSupport::Concern

  included do
    # How long a Meme stays up after its last Vote, so the room can react before the next one. Zero cuts straight
    # to the next Meme. Tests may change it.
    class_attribute :vote_hold, default: 3.seconds
  end

  # True while a Meme is under vote and every present eligible voter has voted. With nobody left to wait for
  # (no present voter) it is false, so the timers run the Game instead.
  def vote_complete?
    return false unless vote? && current_meme

    pending = present_game_players.where.not(id: current_meme.game_player_id)
    pending.any? && !pending.where.not(id: current_meme.votes.select(:game_player_id)).exists?
  end

  # The vote is complete: move the deadline up so the next Meme comes `vote_hold` from now (the deadline plus the
  # vote's late-tap grace). Same phase, bumped phase_seq so only the new deadline job is live, and the phones are
  # re-sent the screen so the countdown shows the short wait. Never pushes a deadline later, so a second call
  # (another Player going Away) or a vote already nearly out of time changes nothing. Call under the Room lock.
  def hold_vote!
    return advance!(from_seq: phase_seq) unless vote_hold.positive?

    held_until = Time.current + vote_hold - Room::PhaseEngine::VOTE_GRACE
    return false if phase_deadline_at <= held_until

    update!(phase_seq: phase_seq + 1, phase_deadline_at: held_until)
  end
end
