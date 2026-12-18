require 'test_helper'

class RoomResyncTest < ActiveSupport::TestCase
  setup do
    seed_templates(Room::MIN_DEALABLE_TEMPLATES)
    @room = room_with_players
  end

  test 'in Waiting it re-sends the Player list with this viewer’s Kick buttons, the preset, Packs and Start gate' do
    streams = Room::Resync.new(@room.player_for('ada')).streams(shown_phase: 'waiting')

    assert_includes streams, '<turbo-stream action="update" target="players">'
    %w[Ada Bob Cy Kick].each { |text| assert_includes streams, text }
    %w[captioning_preset pack_list start_gate].each do |target|
      assert_includes streams, %(<turbo-stream action="replace" target="#{target}">)
    end
    assert_not_includes streams, 'player-joined', 'a resync is the current state, not a fresh arrival'
  end

  test 'nobody but the Host gets Kick buttons' do
    assert_not_includes Room::Resync.new(@room.player_for('bob')).streams(shown_phase: 'waiting'), 'Kick'
  end

  test 'a page still showing Waiting after the Game started gets its whole screen' do
    @room.start(by: @room.player_for('ada'))

    streams = Room::Resync.new(@room.player_for('bob')).streams(shown_phase: 'waiting')

    assert_includes streams, '<turbo-stream action="replace" target="screen">'
    assert_includes streams, 'data-phase="captioning"'
  end

  test 'a page already on the current mid-Game phase gets nothing, so a caption being typed is left alone' do
    @room.start(by: @room.player_for('ada'))

    assert_nil Room::Resync.new(@room.player_for('bob')).streams(shown_phase: 'captioning')
  end
end
