require 'test_helper'
require 'turbo/broadcastable/test_helper'

# A Meme's vote closes early once every present eligible voter has voted: the Meme stays up for the hold, then the
# next one comes.
class RoomVoteEarlyCloseTest < ActiveSupport::TestCase
  include ActiveJob::TestHelper
  include Turbo::Broadcastable::TestHelper

  setup do
    @room = room_with_players
    seed_templates(30)
    @room.start(by: @room.player_for('ada'))
    submit_memes(@room, 'ada', 'bob', 'cy') # every present Player submitted: Captioning ends early into the vote
    @room.reload
    @first = @room.current_meme
    clear_enqueued_jobs
  end

  def hold_ends_at = @room.reload.phase_deadline_at + Room::PhaseEngine::VOTE_GRACE

  # The first Meme's vote is complete and held: still on screen, due to move on `vote_hold` from now.
  def assert_held
    assert @room.reload.vote?
    assert_equal @first.id, @room.current_meme_id
    assert_in_delta (Time.current + Room.vote_hold).to_f, hold_ends_at.to_f, 1.0
  end

  # The first Meme's vote was held, then closed by its deadline job, and the next Meme is up.
  def assert_closed
    assert_held
    travel_to(hold_ends_at, with_usec: true) { PhaseDeadlineJob.perform_now(@room.id, @room.phase_seq) }
    assert @room.reload.vote?
    assert_equal 1, @room.current_meme.position
    assert_not_equal @first.id, @room.current_meme_id
  end

  def meme = @room.reload.current_meme

  def author_token = meme.game_player.player.browser_token

  def others = %w[ada bob cy] - [author_token]

  def vote(token, kind = 'up')
    @room.cast_vote(by: @room.player_for(token), meme_id: meme.id, kind:)
  end

  def go_away(token)
    player = @room.player_for(token)
    player.update!(away_at: Time.current)
    @room.player_went_away!(player)
  end

  test 'the vote stays open until every eligible voter has voted, then the next Meme is up' do
    vote(others.first)

    assert @room.reload.vote?
    vote(others.last, 'down')

    assert_closed
    assert_equal [1, 0, 1], [@first.reload.up_count, @first.meh_count, @first.down_count]
  end

  test 'a Buddy counts as a Vote toward the early close' do
    vote(others.first, 'buddy')
    assert @room.reload.vote?
    vote(others.last)

    assert_closed
  end

  test 'the Memes author is not waited for' do
    vote(others.first)
    vote(others.last)

    assert_equal 2, @first.votes.count
    assert_closed
  end

  test 'an Away voter is not waited for and their missing Vote counts as meh' do
    go_away(others.first)

    assert @room.reload.vote?
    vote(others.last)

    assert_closed
    assert_equal 1, @first.votes.count
    assert_equal 1, @first.reload.meh_count
  end

  test 'the last voter yet to vote going Away completes the vote' do
    vote(others.first)
    assert @room.reload.vote?

    go_away(others.last)

    assert_closed
  end

  test 'an Away author does not count and does not stop the vote closing' do
    go_away(author_token)
    vote(others.first)
    vote(others.last)

    assert_closed
  end

  test 'with every voter Away nothing closes early' do
    others.each { |token| go_away(token) }

    assert @room.reload.vote?
  end

  test 'a Spectator is never waited for' do
    Room.join(code: @room.code, nickname: 'Dee', browser_token: 'dee')
    vote(others.first)
    vote(others.last)

    assert_closed
  end

  test 'the deadline job left behind does nothing' do
    stale_seq = @room.phase_seq
    vote(others.first)
    vote(others.last)
    next_seq = @room.reload.phase_seq

    travel_to(@room.phase_deadline_at + 1.second) { PhaseDeadlineJob.perform_now(@room.id, stale_seq) }

    assert_equal next_seq, @room.reload.phase_seq
    assert_closed
  end

  test 'the Meme stays up for the hold after the last Vote and is not scored until it ends' do
    vote(others.first)
    vote(others.last)

    assert_held
    assert_equal [0, 0], [@first.reload.up_count, @first.points], 'nothing is scored during the hold'
    travel_to(hold_ends_at - 0.5.seconds, with_usec: true) { PhaseDeadlineJob.perform_now(@room.id, @room.phase_seq) }
    assert_equal @first.id, @room.reload.current_meme_id, 'the deadline job does nothing before the hold ends'
    assert_closed
    assert_equal 2, @first.reload.up_count
  end

  test 'the hold re-sends each phone the vote screen, so its countdown shows the short wait' do
    vote(others.first)
    ActionCable.server.pubsub.clear
    vote(others.last)

    @room.players.each do |player|
      screens = capture_turbo_stream_broadcasts([@room, player]).select { |stream| stream['target'] == 'screen' }
      assert_equal 1, screens.size, player.nickname
    end
  end

  test 'nothing after the last Vote pushes the hold later' do
    vote(others.first)
    vote(others.last)
    held = [@room.reload.phase_seq, @room.phase_deadline_at]

    travel(1.second) { go_away(author_token) }

    assert_equal held, [@room.reload.phase_seq, @room.phase_deadline_at]
  end

  test 'a vote already closer to its deadline than the hold keeps its deadline' do
    deadline = @room.phase_deadline_at
    travel_to(deadline - 1.second) do
      vote(others.first)
      vote(others.last)
    end

    assert_equal deadline, @room.reload.phase_deadline_at
    assert_equal @first.id, @room.current_meme_id
  end

  test 'with no hold the next Meme is up straight away' do
    original = Room.vote_hold
    Room.vote_hold = 0
    vote(others.first)
    vote(others.last)

    assert_equal 1, @room.reload.current_meme.position
  ensure
    Room.vote_hold = original
  end
end
